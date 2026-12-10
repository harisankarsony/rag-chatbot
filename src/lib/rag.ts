/**
 * RAG retrieval pipeline for Sreedhareeyam knowledge base queries.
 *
 * Translates non-English queries in parallel with direct embedding, fans out comparison
 * sub-queries when needed, queries Upstash Vector with relevance filtering, and performs
 * mirror-aware per-page deduplication before formatting context for Gemini.
 */

import { isAuthConfigError, isRateLimitError } from "@/lib/chat-errors";
import { embedText, translateQueryToEnglish } from "@/lib/gemini";
import { isRomanizedNonEnglishQuery } from "@/lib/language-detect";
import { getLanguageOption } from "@/lib/languages";
import { formatContext } from "@/lib/prompts";
import { getVectorIndex } from "@/lib/upstash";
import type { Source } from "@/types";
import type { UIMessage } from "ai";

const FETCH_TOP_K = 20;
const COMPARISON_SUBQUERY_TOP_K = 10;
const FINAL_TOP_K = 8;
const MIN_RELEVANCE_SCORE = 0.78;
const MAX_CHUNKS_PER_CANONICAL_PAGE = 2;
const VECTOR_TIMEOUT_MS = 8_000;
const SHOP_VECTOR_ID_PREFIX = "hareeyam_com_shop_ayurveda_products_";

const PRODUCT_INTENT_PATTERN =
  /\b(buy|purchase|order|shop|store|price|cost|drop|drops|eyedrop|eyedrops|sunetra|kajal|face\s*pack|product|products|sreemed|medicine|medicines|prescription|farmherbs)\b/i;

const EXPLICIT_SREEDHAREEYAM_PRODUCT_PATTERN =
  /\b(sreedhareeyam|sreemed|sunetra|farmherbs|herbal\s+(?:baby\s+)?kajal|kajal|face\s*pack|eye\s*drops?|eyedrops?|ayurved\w*)\b/i;

export interface RetrievedChunk {
  id: string;
  score: number;
  text: string;
  source: string;
  title: string;
  chunkIndex: number;
}

export interface RetrievalResult {
  chunks: RetrievedChunk[];
  context: string | undefined;
  sources: Source[];
}

interface VectorMetadata extends Record<string, unknown> {
  text?: string;
  source?: string;
  title?: string;
  chunkIndex?: number;
}

const MIRROR_ALIASES: Record<string, string> = {
  "/hospital/treatment-protocols": "/treatment-methods",
  "/hospital/specialities-in-eyecare": "/ayurvedic-ophthalmology",
  "/hospital/diagnostic-practices": "/diagnostic-technology",
  "/hospital/legacy": "/our-legacy",
};

const PURE_GREETING_PATTERN =
  /^(hi+|hello+|hey+|namaste|good (morning|afternoon|evening|night)|thanks?|thank you(?: very much| so much)?|thanks a lot|ok|okay|bye|goodbye|who are you|what can you do)[!.?,\s]*$/i;

const FOLLOWUP_REFERENCE_PATTERN =
  /\b(it|its|that|this|they|them|their|those|there|these|same)\b/i;

const FOLLOWUP_PREFIX_PATTERN =
  /^(and|also|what about|how about|tell me more|more details|explain more|why\??|how\??)\b/i;

const COMPARISON_PATTERNS: RegExp[] = [
  /\bdifferences?\s+between\s+(.+?)\s+and\s+(.+)/i,
  /\bcompare\s+(.+?)\s+(?:and|with|to|vs\.?|versus)\s+(.+)/i,
  /(.+?)\s+(?:vs\.?|versus|compared\s+(?:to|with))\s+(.+)/i,
];

function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  label: string,
): Promise<T> {
  let timerId: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    promise,
    new Promise<never>((_, reject) => {
      timerId = setTimeout(
        () => reject(new Error(`${label} timed out after ${timeoutMs}ms`)),
        timeoutMs,
      );
    }),
  ]).finally(() => {
    if (timerId !== undefined) clearTimeout(timerId);
  });
}

function cleanComparisonEntity(raw: string): string {
  return raw
    .replace(/\b(?:at|in|from|offered\s+at)\s+sreedhareeyam.*$/i, "")
    .replace(/[?!.,;:\s]+$/g, "")
    .replace(/^(?:the|a|an)\s+/i, "")
    .trim();
}

/**
 * Extracts two sub-queries for comparison prompts (e.g., "Compare A and B" or "A vs B")
 * so retrieval balances coverage across both entities instead of skewing toward one side.
 */
export function extractComparisonSubQueries(
  query: string,
): [string, string] | null {
  for (const pattern of COMPARISON_PATTERNS) {
    const match = query.match(pattern);
    if (!match) continue;
    const sideA = cleanComparisonEntity(match[1] ?? "");
    const sideB = cleanComparisonEntity(match[2] ?? "");
    if (
      sideA.length >= 3 &&
      sideB.length >= 3 &&
      sideA.length <= 80 &&
      sideB.length <= 80 &&
      sideA.toLowerCase() !== sideB.toLowerCase()
    ) {
      return [sideA, sideB];
    }
  }
  return null;
}

function interleaveCandidateLists(lists: RetrievedChunk[][]): RetrievedChunk[] {
  const merged: RetrievedChunk[] = [];
  const maxLength = Math.max(0, ...lists.map((list) => list.length));
  for (let i = 0; i < maxLength; i++) {
    for (const list of lists) {
      const item = list[i];
      if (item) merged.push(item);
    }
  }
  return merged;
}

function extractMessageText(message: UIMessage): string {
  return message.parts
    .filter((p): p is { type: "text"; text: string } => p.type === "text")
    .map((p) => p.text)
    .join(" ")
    .trim();
}

/**
 * Builds the query string to embed. Skips empty text and simple greetings.
 * Appends the previous user turn only when the latest turn relies on prior context.
 */
function buildSearchQuery(messages: UIMessage[]): string | undefined {
  const userTurns = messages
    .filter((m) => m.role === "user")
    .map(extractMessageText)
    .filter(Boolean);

  const latest = userTurns[userTurns.length - 1];
  if (!latest || PURE_GREETING_PATTERN.test(latest)) {
    return undefined;
  }

  const previous = userTurns[userTurns.length - 2];
  const wordCount = latest.split(/\s+/).filter(Boolean).length;
  const needsPriorContext =
    FOLLOWUP_PREFIX_PATTERN.test(latest) ||
    (FOLLOWUP_REFERENCE_PATTERN.test(latest) && wordCount <= 12);

  if (previous && needsPriorContext && !PURE_GREETING_PATTERN.test(previous)) {
    return `${previous} — ${latest}`;
  }

  return latest;
}

/**
 * Maps known corporate vs /hospital mirror URLs (e.g. /treatment-methods and
 * /hospital/treatment-protocols) to a shared canonical key so duplicate blurbs
 * do not consume multiple top-K slots.
 */
function getCanonicalSourceKey(url: string): string {
  try {
    const parsed = new URL(url);
    const pathname = parsed.pathname.replace(/\/+$/, "") || "/";
    if (MIRROR_ALIASES[pathname]) {
      return `${parsed.origin}${MIRROR_ALIASES[pathname]}`;
    }
    const sharedHospitalMatch = pathname.match(/^\/hospital\/([^/]+)$/);
    if (sharedHospitalMatch) {
      return `${parsed.origin}/${sharedHospitalMatch[1]}`;
    }
    return `${parsed.origin}${pathname}`;
  } catch {
    return url.trim();
  }
}

/**
 * Two-pass selection:
 *  Pass 1: Take at most 1 chunk per canonical page to maximize topic breadth.
 *  Pass 2: Backfill up to FINAL_TOP_K with up to 2 chunks per canonical page
 *          if fewer than FINAL_TOP_K distinct pages passed MIN_RELEVANCE_SCORE.
 */
function selectDiverseChunks(candidates: RetrievedChunk[]): RetrievedChunk[] {
  const selected: RetrievedChunk[] = [];
  const selectedIds = new Set<string>();
  const usedFingerprints = new Set<string>();
  const perPageCount = new Map<string, number>();

  const tryPick = (chunk: RetrievedChunk, maxPerPage: number): boolean => {
    if (selectedIds.has(chunk.id)) return false;

    const fingerprint = chunk.text.replace(/\s+/g, " ").trim().toLowerCase().slice(0, 180);
    if (usedFingerprints.has(fingerprint)) return false;

    const key = getCanonicalSourceKey(chunk.source);
    const count = perPageCount.get(key) ?? 0;
    if (count >= maxPerPage) return false;

    selected.push(chunk);
    selectedIds.add(chunk.id);
    usedFingerprints.add(fingerprint);
    perPageCount.set(key, count + 1);
    return true;
  };

  for (const chunk of candidates) {
    if (selected.length >= FINAL_TOP_K) break;
    tryPick(chunk, 1);
  }

  if (selected.length < FINAL_TOP_K) {
    for (const chunk of candidates) {
      if (selected.length >= FINAL_TOP_K) break;
      tryPick(chunk, MAX_CHUNKS_PER_CANONICAL_PAGE);
    }
  }

  return selected;
}

function mapRawMatches(
  rawMatches: Array<{ id: string | number; score?: number; metadata?: VectorMetadata }>,
): RetrievedChunk[] {
  const filtered: RetrievedChunk[] = [];
  for (const match of rawMatches) {
    const score = match.score ?? 0;
    const text = match.metadata?.text?.trim();
    const source = match.metadata?.source?.trim();
    if (score < MIN_RELEVANCE_SCORE || !text || !source) {
      continue;
    }

    filtered.push({
      id: String(match.id),
      score,
      text,
      source,
      title: match.metadata?.title?.trim() || "Sreedhareeyam Official Page",
      chunkIndex: Number(match.metadata?.chunkIndex ?? 0),
    });
  }
  return filtered;
}

function shouldTranslateForSearch(query: string, languageId?: string): boolean {
  if (/[^\x00-\x7F]/.test(query)) return true;
  if (isRomanizedNonEnglishQuery(query, languageId)) return true;
  const lang = getLanguageOption(languageId);
  return lang.id !== "auto" && lang.id !== "en";
}

/**
 * Runs query embedding + Upstash Vector search and returns deduplicated chunks,
 * a formatted context block for the system prompt, and deduplicated sources.
 */
export async function retrieveRelevantContext(
  messages: UIMessage[],
  languageId?: string,
): Promise<RetrievalResult> {
  const empty: RetrievalResult = { chunks: [], context: undefined, sources: [] };
  const rawSearchQuery = buildSearchQuery(messages);
  if (!rawSearchQuery) {
    return empty;
  }

  let effectiveQuery = rawSearchQuery;
  let precomputedRawVector: number[] | null = null;

  if (shouldTranslateForSearch(rawSearchQuery, languageId)) {
    // Run direct multilingual embedding and English query translation in parallel
    // so a slow/timed-out translation never stalls retrieval.
    const [rawEmbedResult, translateResult] = await Promise.allSettled([
      embedText(rawSearchQuery),
      translateQueryToEnglish(rawSearchQuery),
    ]);

    if (rawEmbedResult.status === "fulfilled") {
      precomputedRawVector = rawEmbedResult.value;
    }

    if (translateResult.status === "fulfilled") {
      const translated = translateResult.value.trim();
      if (translated) {
        effectiveQuery = translated;
      }
      if (PURE_GREETING_PATTERN.test(effectiveQuery)) {
        return empty;
      }
    } else {
      const err = translateResult.reason;
      if (isAuthConfigError(err)) {
        throw err;
      }
      console.warn(
        "Query translation failed/timed out; falling back to direct multilingual embedding:",
        err,
      );
    }
  }

  let queryVectors: number[][];
  try {
    const comparisonSides = extractComparisonSubQueries(effectiveQuery);
    const queriesToEmbed = comparisonSides
      ? [effectiveQuery, comparisonSides[0], comparisonSides[1]]
      : [effectiveQuery];

    if (
      precomputedRawVector &&
      queriesToEmbed.length === 1 &&
      effectiveQuery === rawSearchQuery
    ) {
      queryVectors = [precomputedRawVector];
    } else {
      queryVectors = await Promise.all(queriesToEmbed.map((q) => embedText(q)));
    }
  } catch (error: unknown) {
    if (isAuthConfigError(error) || isRateLimitError(error)) {
      throw error;
    }
    if (precomputedRawVector) {
      queryVectors = [precomputedRawVector];
    } else {
      console.warn("Embedding failed, continuing without retrieved context:", error);
      return empty;
    }
  }

  try {
    const vectorIndex = getVectorIndex();
    const wantsProducts = PRODUCT_INTENT_PATTERN.test(effectiveQuery);

    const queryPromises = queryVectors.map((vector, idx) =>
      withTimeout(
        vectorIndex.query<VectorMetadata>({
          vector,
          topK: idx === 0 ? FETCH_TOP_K : COMPARISON_SUBQUERY_TOP_K,
          includeMetadata: true,
        }),
        VECTOR_TIMEOUT_MS,
        "Upstash Vector query",
      ),
    );

    const shopPromise = wantsProducts
      ? withTimeout(
          vectorIndex.fetch<VectorMetadata>(
            { prefix: SHOP_VECTOR_ID_PREFIX },
            { includeMetadata: true },
          ),
          VECTOR_TIMEOUT_MS,
          "Upstash Vector fetch",
        )
      : Promise.resolve([]);

    const [matchLists, shopRecords] = await Promise.all([
      Promise.all(queryPromises),
      shopPromise,
    ]);

    const mappedLists = matchLists.map(mapRawMatches);
    const hasRelevantHits = mappedLists.some((list) => list.length > 0);
    const comparisonHits =
      mappedLists.length > 1
        ? interleaveCandidateLists(mappedLists)
        : (mappedLists[0] ?? []);

    const allowShopBoost =
      wantsProducts &&
      (hasRelevantHits || EXPLICIT_SREEDHAREEYAM_PRODUCT_PATTERN.test(effectiveQuery));

    const shopChunks: RetrievedChunk[] = [];
    if (allowShopBoost) {
      const validShopRecords = shopRecords
        .filter((rec): rec is NonNullable<typeof rec> => Boolean(rec?.metadata?.text && rec?.metadata?.source))
        .sort((a, b) => Number(b.metadata?.chunkIndex ?? 0) - Number(a.metadata?.chunkIndex ?? 0));

      for (const rec of validShopRecords.slice(0, MAX_CHUNKS_PER_CANONICAL_PAGE)) {
        const text = rec.metadata?.text?.trim();
        const source = rec.metadata?.source?.trim();
        if (!text || !source) continue;
        shopChunks.push({
          id: String(rec.id),
          score: 1,
          text,
          source,
          title: rec.metadata?.title?.trim() || "Shop Sreedhareeyam Ayurveda Products",
          chunkIndex: Number(rec.metadata?.chunkIndex ?? 0),
        });
      }
    }

    const candidates = [...shopChunks, ...comparisonHits];
    if (candidates.length === 0) {
      return empty;
    }

    const chunks = selectDiverseChunks(candidates);
    const context = formatContext(chunks);

    const seenSourceUrls = new Set<string>();
    const sources: Source[] = [];
    for (const chunk of chunks) {
      if (seenSourceUrls.has(chunk.source)) continue;
      seenSourceUrls.add(chunk.source);
      sources.push({
        url: chunk.source,
        title: chunk.title,
        text: chunk.text,
      });
    }

    return {
      chunks,
      context: context || undefined,
      sources,
    };
  } catch (error: unknown) {
    if (isAuthConfigError(error)) {
      throw error;
    }
    console.warn("RAG retrieval failed, continuing without retrieved context:", error);
    return empty;
  }
}
