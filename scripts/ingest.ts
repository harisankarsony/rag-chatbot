/**
 * Knowledge-base ingestion script for Sreedhareeyam RAG retrieval.
 *
 * Run with:
 *   npm run ingest                  (ingest from cache if present, else crawl)
 *   npm run ingest -- --dry-run     (inspect cleaned pages, chunk stats, no API writes)
 *   npm run ingest -- --fetch-missing (also scrape missed core eye-care URLs into cache)
 *
 * Pipeline:
 *  1. Crawl https://www.sreedhareeyam.com/ with Firecrawl (or load local cache)
 *  2. Strip navbars, cookie modals, map widgets, sitemaps, and duplicate boilerplate
 *  3. Split cleaned Markdown via RecursiveCharacterTextSplitter
 *  4. Embed chunks with Gemini gemini-embedding-001 (768 dimensions)
 *  5. Batch-upsert vectors + metadata into Upstash Vector
 */

import crypto from "crypto";
import fs from "fs";
import path from "path";
import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";
import Firecrawl from "@mendable/firecrawl-js";
import { Index } from "@upstash/vector";
import { GoogleGenerativeAI, type EmbedContentRequest } from "@google/generative-ai";

interface DimensionalEmbedRequest extends EmbedContentRequest {
  outputDimensionality?: number;
}

type ScrapedDoc = {
  markdown?: string;
  metadata?: {
    title?: string;
    url?: string;
  };
};

// ── Config ────────────────────────────────────────────────────────────────────
const TARGET_URL = "https://www.sreedhareeyam.com/";
const CHUNK_SIZE = 900;
const CHUNK_OVERLAP = 180;
const MIN_CHUNK_CHARS = 80;
const BATCH_SIZE = 40; // 40 chunks per batch (under Gemini 100 items/min ceiling)
const CACHE_FILE = path.resolve(process.cwd(), "scripts/.cache_crawled_pages.json");

// Patterns to exclude (irrelevant, auth, XML sitemaps, legal, old camp/news archives)
const EXCLUDED_PATTERNS = [
  /\.xml$/i,
  /\/login$/i,
  /\/csr-policy/i,
  /\/privacy-policy/i,
  /\/terms/i,
  /\/disclaimer/i,
  /\/sitemap/i,
  /\/camp/i,
  /mobile-eye-clinic/i,
  /\/gallery/i,
  /\/news/i,
  /\/events/i,
  /\/page\/\d+/i,
  /\/tag\//i,
  /\/category\//i,
  /\/author\//i,
  /\?page=/i,
];

// High-value core eye-care & hospital pages from sreedhareeyam.com sitemaps
// that may be skipped when Firecrawl's crawl limit caps at 120 pages.
const CORE_EYE_CARE_URLS = [
  "https://www.sreedhareeyam.com/hospital/5-eye-specialities/corneal-and-scleral-disease--279",
  "https://www.sreedhareeyam.com/hospital/5-eye-specialities/vascular-disease--280",
  "https://www.sreedhareeyam.com/hospital/departments",
  "https://www.sreedhareeyam.com/hospital/accreditations",
  "https://www.sreedhareeyam.com/hospital/general-treatments/abhyanga-massage--67",
  "https://www.sreedhareeyam.com/hospital/general-treatments/shirodhara--68",
  "https://www.sreedhareeyam.com/hospital/blog/diabetic-retinopathy-ayurvedic-treatment-73",
  "https://www.sreedhareeyam.com/hospital/blog/cataract-treatment-without-surgery-103",
  "https://www.sreedhareeyam.com/hospital/blog/ayurvedic-treatment-dry-eyes-74",
  "https://www.sreedhareeyam.com/hospital/blog/ayurvedic-treatment-retinitis-pigmentosa-82",
  "https://www.sreedhareeyam.com/hospital/blog/ayurvedic-treatment-computer-vision-syndrome-83",
  "https://www.sreedhareeyam.com/hospital/blog/panchakarma-for-eyes-188",
  "https://www.sreedhareeyam.com/hospital/blog/ayurveda-treatment-for-uveitis-185",
  "https://www.sreedhareeyam.com/hospital/blog/ayurvedic-management-for-stargardt-disease-187",
  "https://www.sreedhareeyam.com/hospital/blog/ayurvedic-management-of-central-serous-retinopathy-156",
  "https://www.sreedhareeyam.com/hospital/blog/ayurvedic-treatments-for-pterygium-84",
  "https://www.sreedhareeyam.com/hospital/blog/ayurvedic-squint-eye-treatment-94",
  "https://www.sreedhareeyam.com/blog/ayurvedic-treatment-for-astigmatism-81",
];

// ── Clients ───────────────────────────────────────────────────────────────────
function getClients(requireWriteClients: boolean) {
  const firecrawlKey = process.env.FIRECRAWL_API_KEY;
  const upstashUrl = process.env.UPSTASH_VECTOR_REST_URL;
  const upstashToken = process.env.UPSTASH_VECTOR_REST_TOKEN;
  const googleKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY;

  if (requireWriteClients) {
    if (!upstashUrl) throw new Error("Missing UPSTASH_VECTOR_REST_URL in .env.local");
    if (!upstashToken) throw new Error("Missing UPSTASH_VECTOR_REST_TOKEN in .env.local");
    if (!googleKey) throw new Error("Missing GOOGLE_GENERATIVE_AI_API_KEY in .env.local");
  }

  return {
    firecrawl: firecrawlKey ? new Firecrawl({ apiKey: firecrawlKey }) : null,
    vectorIndex:
      upstashUrl && upstashToken ? new Index({ url: upstashUrl, token: upstashToken }) : null,
    genAI: googleKey ? new GoogleGenerativeAI(googleKey) : null,
  };
}

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Sleep for ms milliseconds. */
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Parse the exact retry delay requested by Gemini API on 429, or fallback to 60s. */
function getRetryDelayMs(err: unknown): number {
  if (err instanceof Error) {
    const match =
      err.message.match(/retry in ([\d.]+)s/i) ||
      err.message.match(/retryDelay[:\s]+'(\d+)s'/i);
    if (match) {
      const sec = Math.ceil(parseFloat(match[1]));
      return (sec + 3) * 1000;
    }
  }
  return 60 * 1000;
}

/**
 * Embed up to 40 texts in a SINGLE API call using Gemini batchEmbedContents.
 * Automatically pauses on 429 per-minute rate limits and resumes.
 */
async function batchEmbedTexts(
  genAI: GoogleGenerativeAI,
  texts: string[],
  maxRetries = 10
): Promise<number[][]> {
  const model = genAI.getGenerativeModel({ model: "gemini-embedding-001" });
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const requests: DimensionalEmbedRequest[] = texts.map((text) => ({
        content: { role: "user", parts: [{ text }] },
        outputDimensionality: 768,
      }));

      const result = await model.batchEmbedContents({ requests });
      return result.embeddings.map((e) => e.values);
    } catch (err: unknown) {
      const isRateLimit =
        typeof err === "object" &&
        err !== null &&
        (("status" in err && (err as { status: number }).status === 429) ||
          ("message" in err && String((err as { message: string }).message).includes("429")));

      if (!isRateLimit && attempt >= 3) {
        throw err;
      }
      if (attempt >= maxRetries) {
        throw err;
      }

      const delayMs = isRateLimit ? getRetryDelayMs(err) : Math.pow(2, attempt) * 1000;
      console.warn(
        `\n    ⏳ Rate limit reached. Pausing for ${(delayMs / 1000).toFixed(0)}s before resuming …`
      );
      await sleep(delayMs);
    }
  }
  throw new Error("Failed to batch embed texts after retries");
}

/** Check whether a URL should be excluded from indexing. */
function isExcludedUrl(url: string): boolean {
  return EXCLUDED_PATTERNS.some((pat) => pat.test(url));
}

/** Normalize page titles by removing repetitive SEO suffixes. */
function cleanPageTitle(rawTitle: string): string {
  return rawTitle
    .replace(/\s*\|\s*NABH Accredited/gi, "")
    .replace(/\s*-\s*Sreedhareeyam Ayurvedic Eye Hospital\s*$/i, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

/**
 * Strip repeating headers/navbars, cookie consent modals, floating CTA bars,
 * Google Maps widget shortcut tables, and carousel duplicates from markdown.
 */
function cleanMarkdown(raw: string, sourceUrl: string): string {
  let text = raw.replace(/\u00A0|\u202F/g, " ");

  const hasBookingLink = text.includes("https://booking.sreedhareeyam.com/");

  // 1. Strip corporate double-navbar up through "Sign in](.../login)"
  const loginMarker = "Sign in](https://www.sreedhareeyam.com/login)";
  const loginIdx = text.lastIndexOf(loginMarker);
  if (loginIdx >= 0) {
    text = text.slice(loginIdx + loginMarker.length);
  }

  // 2. Strip /hospital/ sidebar menu ending at "- [How to Reach](.../hospital/how-to-reach)"
  const reachMarker = "- [How to Reach](https://www.sreedhareeyam.com/hospital/how-to-reach)";
  const reachIdx = text.indexOf(reachMarker);
  if (reachIdx >= 0 && reachIdx < 2500) {
    text = text.slice(reachIdx + reachMarker.length);
  }

  // 3. Strip bottom floating DAAHS popup, quick action buttons, and cookie consent modal
  for (const cutMarker of [
    "[Kerala Govt.-Approved DAAHS Diploma Programmes]",
    "- Book An Appointment](https://booking.sreedhareeyam.com/)",
    "## Your privacy choices",
  ]) {
    const idx = text.indexOf(cutMarker);
    if (idx >= 0) {
      text = text.slice(0, idx);
    }
  }

  // 4. Strip embedded Google Maps iframe keyboard shortcut tables & review disclaimers
  text = text
    .replace(/\| Keystroke \| Action \|[\s\S]*?\[Report a map error\]\([^\)]*\)/g, "")
    .replace(
      /\d\.\d\s+\(\s*\[\d+\]\(https:\/\/maps\.google\.com\/[^\)]*\)\)\s*Reviews aren't verified by Google[\s\S]*?\[Learn more\]\([^\)]*\)/g,
      ""
    )
    .replace(/\nKeyboard shortcuts[\s\S]*?(?=\n## |\n# |$)/g, "");

  // 5. Strip images, UI button chrome, breadcrumbs, and standalone nav bullets
  text = text
    .replace(/\[?!\[[^\]]*\]\([^\)]*\)(?:\]\([^\)]*\))?/g, "")
    .replace(
      /\[(View Profile|View Details|Get Direction|Get directions \(opens in new tab\)|Open in Maps|Click here!|More Details|More About Us)\]\([^\)]*\)/gi,
      ""
    )
    // Strip redundant markdown link title attributes ("[Text](url \"Title\")" -> "[Text](url)")
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s\)]+)\s+"[^"]*"\)/g, "[$1]($2)")
    .replace(
      /^(Sreedhareeyam Corporate|Sreedhareeyam Hospital|Hospital|## Details|Previous|Next|\* \* \*|Order onlineWrite message|Send Message|Filters)\s*$/gim,
      ""
    )
    .replace(/^\s*[-*]\s+\[[^\]]*\]\(https?:\/\/[^\)]*\)\s*$/gm, "")
    .replace(/Select SubjectOrder MedicinesBulk Medicine OrderDoctor ConsultationOnline ConsultationContact BranchOthers/g, "Available inquiry and consultation options: Order Medicines, Bulk Medicine Order, Doctor Consultation, Online Consultation, Contact Branch, Others.")
    .replace(/©\s*\d{4}.*?$/gim, "")
    .replace(/All\s+Rights\s+Reserved.*?$/gim, "")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  // Preserve the official appointment portal link cleanly on contact pages
  if (
    hasBookingLink &&
    /\/contact\/?$|\/hospital\/contact\/?$/i.test(sourceUrl) &&
    !text.includes("booking.sreedhareeyam.com")
  ) {
    text += "\n\n## Online Appointment & Consultation Booking\nBook an appointment or online consultation via Sreedhareeyam's official booking portal: https://booking.sreedhareeyam.com/";
  }

  // 6. Deduplicate repeated carousel blocks / identical long paragraphs & duplicate adjacent headings
  const seenWithinPage = new Set<string>();
  const dedupedParas: string[] = [];
  let prevComparable = "";
  for (const para of text.split(/\n\n+/)) {
    const normalized = para.replace(/\s+/g, " ").trim();
    if (normalized.length < 3) continue;
    const comparable = normalized.replace(/^#+\s*/, "").toLowerCase();
    if (comparable === prevComparable) continue;
    if (normalized.length > 60) {
      if (seenWithinPage.has(normalized)) continue;
      seenWithinPage.add(normalized);
    }
    dedupedParas.push(para.trim());
    prevComparable = comparable;
  }

  return dedupedParas.join("\n\n").trim();
}

/** Filter out low-value leftover chunks (empty stubs, URL-only lists, cookie leaks). */
function isValidChunk(text: string): boolean {
  const cleaned = text.trim();
  if (cleaned.length < MIN_CHUNK_CHARS) return false;

  // Measure human-readable text length (ignoring markdown URL targets)
  const visibleText = cleaned
    .replace(/\[([^\]]+)\]\([^\)]*\)/g, "$1")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (visibleText.length < MIN_CHUNK_CHARS) return false;

  if (/cookie policy|privacy policy|terms of use|all rights reserved|your privacy choices|accept allreject all/i.test(cleaned)) {
    return false;
  }

  return true;
}

/** Generate a unique, readable Upstash vector ID prefix from a URL. */
function urlToId(url: string): string {
  const hash = crypto.createHash("md5").update(url).digest("hex").slice(0, 8);
  const clean = url
    .replace(/^https?:\/\//, "")
    .replace(/[^a-zA-Z0-9]/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(-35);
  return `${clean}_${hash}`;
}

// ── Main ─────────────────────────────────────────────────────────────────────
async function main() {
  const args = new Set(process.argv.slice(2));
  const isDryRun = args.has("--dry-run");
  const fetchMissing = args.has("--fetch-missing");

  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log("🚀  Sreedhareeyam RAG Ingestion Pipeline");
  if (isDryRun) console.log("🧪  MODE: --dry-run (no Gemini or Upstash calls)");
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n");

  const { firecrawl, vectorIndex, genAI } = getClients(!isDryRun);

  // ── STEP 1: Load cache or Crawl ────────────────────────────────────────────
  let rawPages: ScrapedDoc[] = [];

  if (fs.existsSync(CACHE_FILE)) {
    console.log("📂  Found cached pages at scripts/.cache_crawled_pages.json");
    rawPages = JSON.parse(fs.readFileSync(CACHE_FILE, "utf-8")) as ScrapedDoc[];
    console.log(`✅  Loaded ${rawPages.length} raw cached pages\n`);
  } else {
    if (!firecrawl) throw new Error("Missing FIRECRAWL_API_KEY in .env.local");
    console.log(`📡  Crawling ${TARGET_URL} (excluding sitemaps, login, policies, news) …`);

    const crawlResult = await firecrawl.crawl(TARGET_URL, {
      limit: 120,
      excludePaths: [
        ".*\\.xml.*",
        "/login.*",
        "/csr-policy.*",
        "/privacy-policy.*",
        "/terms.*",
        "/disclaimer.*",
        "/tag/.*",
        "/category/.*",
        "/author/.*",
        "/page/.*",
        ".*camp.*",
        ".*gallery.*",
        ".*news.*",
      ],
      scrapeOptions: {
        formats: ["markdown"],
        onlyMainContent: true,
      },
    });

    if (crawlResult.status !== "completed" || !crawlResult.data || crawlResult.data.length === 0) {
      throw new Error(
        `Crawl failed (status: ${crawlResult.status}) or returned no pages: ${JSON.stringify(crawlResult)}`
      );
    }

    rawPages = crawlResult.data.map((doc) => ({
      markdown: doc.markdown,
      metadata: {
        title: doc.metadata?.title,
        url: doc.metadata?.url,
      },
    }));

    fs.writeFileSync(CACHE_FILE, JSON.stringify(rawPages, null, 2), "utf-8");
    console.log(`✅  Crawled and cached ${rawPages.length} pages\n`);
  }

  // Optional: batch-scrape any missed core eye-care URLs not yet in cache
  if (fetchMissing) {
    if (!firecrawl) throw new Error("Missing FIRECRAWL_API_KEY in .env.local");
    const cachedSet = new Set(rawPages.map((p) => p.metadata?.url).filter(Boolean));
    const missingUrls = CORE_EYE_CARE_URLS.filter((u) => !cachedSet.has(u));

    if (missingUrls.length > 0) {
      console.log(`🔎  Scraping ${missingUrls.length} missed core eye-care pages via Firecrawl …`);
      const batchResult = await firecrawl.batchScrape(missingUrls, {
        options: {
          formats: ["markdown"],
          onlyMainContent: true,
        },
      });

      if (batchResult.status === "completed" && batchResult.data?.length) {
        const added = batchResult.data.map((doc) => ({
          markdown: doc.markdown,
          metadata: {
            title: doc.metadata?.title,
            url: doc.metadata?.url,
          },
        }));
        rawPages = [...rawPages, ...added];
        fs.writeFileSync(CACHE_FILE, JSON.stringify(rawPages, null, 2), "utf-8");
        console.log(`✅  Added ${added.length} pages to cache (total: ${rawPages.length})\n`);
      } else {
        console.warn(`⚠️   Batch scrape finished with status=${batchResult.status}; continuing with cache.\n`);
      }
    } else {
      console.log("✅  All core eye-care URLs are already in cache.\n");
    }
  }

  // Apply URL exclusions & page cleaning consistently (for both fresh & cached data)
  type CleanedPage = { url: string; title: string; markdown: string };
  const cleanedPages: CleanedPage[] = [];
  const seenUrls = new Set<string>();
  let skippedExcluded = 0;
  let skippedTooShort = 0;

  for (const doc of rawPages) {
    const url = doc.metadata?.url ?? "";
    if (!url || !doc.markdown || seenUrls.has(url)) continue;
    seenUrls.add(url);

    if (isExcludedUrl(url)) {
      skippedExcluded++;
      continue;
    }

    const cleaned = cleanMarkdown(doc.markdown, url);
    if (cleaned.length < MIN_CHUNK_CHARS) {
      skippedTooShort++;
      continue;
    }

    cleanedPages.push({
      url,
      title: cleanPageTitle(doc.metadata?.title ?? url),
      markdown: cleaned,
    });
  }

  console.log(
    `🧹  Cleaned pages: ${cleanedPages.length} kept (skipped ${skippedExcluded} excluded URLs, ${skippedTooShort} empty/wrapper pages)\n`
  );

  // ── STEP 2: Markdown-Aware Chunking + Cross-Page Deduplication ──────────────
  console.log(`✂️   Chunking pages (size=${CHUNK_SIZE}, overlap=${CHUNK_OVERLAP}) …`);

  const splitter = new RecursiveCharacterTextSplitter({
    chunkSize: CHUNK_SIZE,
    chunkOverlap: CHUNK_OVERLAP,
    separators: ["\n# ", "\n## ", "\n### ", "\n#### ", "\n\n", "\n", " ", ""],
  });

  type ChunkRecord = {
    id: string;
    text: string;
    source: string;
    title: string;
    chunkIndex: number;
  };

  const allChunks: ChunkRecord[] = [];
  const seenParaHashes = new Set<string>();
  const seenChunkHashes = new Set<string>();
  let skippedDupParas = 0;
  let skippedDupChunks = 0;

  for (const page of cleanedPages) {
    // Filter out cross-page duplicate marketing paragraphs (> 110 chars) before splitting
    const uniqueParas: string[] = [];
    for (const para of page.markdown.split(/\n\n+/)) {
      const normalized = para.replace(/\s+/g, " ").trim().toLowerCase();
      if (normalized.length > 110) {
        if (seenParaHashes.has(normalized)) {
          skippedDupParas++;
          continue;
        }
        seenParaHashes.add(normalized);
      }
      uniqueParas.push(para);
    }

    const dedupedMarkdown = uniqueParas.join("\n\n").trim();
    if (dedupedMarkdown.length < MIN_CHUNK_CHARS) continue;

    const idPrefix = urlToId(page.url);
    const rawChunks = await splitter.splitText(dedupedMarkdown);

    rawChunks.forEach((rawText, chunkIndex) => {
      const body = rawText.trim().replace(/^[.,;:!?]+\s*/, "").trim();
      if (!isValidChunk(body)) return;

      const chunkHash = body.replace(/\s+/g, " ").toLowerCase();
      if (seenChunkHashes.has(chunkHash)) {
        skippedDupChunks++;
        return;
      }
      seenChunkHashes.add(chunkHash);

      // Anchor each chunk with its page title if not already at the start
      const firstLine = body.split("\n")[0]?.toLowerCase() ?? "";
      const contextualText =
        page.title && !firstLine.includes(page.title.toLowerCase().slice(0, 20))
          ? `[${page.title}]\n${body}`
          : body;

      allChunks.push({
        id: `${idPrefix}__${chunkIndex}`,
        text: contextualText,
        source: page.url,
        title: page.title,
        chunkIndex,
      });
    });
  }

  console.log(`✅  Final clean chunks: ${allChunks.length}`);
  console.log(
    `    (Removed ${skippedDupParas} cross-page duplicate paragraphs, ${skippedDupChunks} duplicate chunks)\n`
  );

  if (allChunks.length === 0) {
    throw new Error("No valid chunks produced after cleaning.");
  }

  console.log("📝  Sample chunks (first 2):");
  allChunks.slice(0, 2).forEach((c, idx) => {
    console.log(`── Sample #${idx + 1} (${c.source}) [${c.text.length} chars] ──`);
    console.log(c.text.slice(0, 320) + (c.text.length > 320 ? " …" : ""));
    console.log();
  });

  if (isDryRun) {
    console.log("🧪  Dry run complete. No embeddings generated and no Upstash writes made.");
    console.log("    Estimated Gemini embedding API items needed:", allChunks.length);
    return;
  }

  if (!genAI || !vectorIndex) {
    throw new Error("Missing Gemini or Upstash clients.");
  }

  // ── STEP 3 & 4: Embed + Upsert ─────────────────────────────────────────────
  console.log(`🔢  Embedding ${allChunks.length} chunks and upserting to Upstash …`);
  console.log(`    (batch size=${BATCH_SIZE}, ~${Math.ceil(allChunks.length / BATCH_SIZE)} batch calls)\n`);

  let totalUpserted = 0;

  for (let i = 0; i < allChunks.length; i += BATCH_SIZE) {
    const chunkBatch = allChunks.slice(i, i + BATCH_SIZE);
    const texts = chunkBatch.map((c) => c.text);

    const vectors = await batchEmbedTexts(genAI, texts);

    const upsertBatch = chunkBatch.map((chunk, idx) => ({
      id: chunk.id,
      vector: vectors[idx],
      metadata: {
        text: chunk.text,
        source: chunk.source,
        title: chunk.title,
        chunkIndex: chunk.chunkIndex,
      },
    }));

    await vectorIndex.upsert(upsertBatch);
    totalUpserted += upsertBatch.length;
    process.stdout.write(`\r    ⬆️  Upserted ${totalUpserted} / ${allChunks.length} chunks …`);

    if (i + BATCH_SIZE < allChunks.length) {
      await sleep(1500);
    }
  }

  console.log("\n");
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log("🎉  Ingestion complete!");
  console.log(`    Cleaned pages : ${cleanedPages.length}`);
  console.log(`    Chunks stored : ${totalUpserted}`);
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log("\n✅  Next step: Run `npm run test-query -- --suite` to verify retrieval quality.");
}

main().catch((err) => {
  console.error("\n❌  Ingestion failed:", err);
  process.exit(1);
});
