/**
 * RAG Retrieval Pipeline — Phase 4 (D15)
 *
 * Embeds the user's query (with lightweight multi-turn follow-up context),
 * queries Upstash Vector, applies relevance thresholding, and performs
 * mirror-aware per-page deduplication before formatting context for Gemini.
 */

import { embedText } from "@/lib/gemini";
import { formatContext } from "@/lib/prompts";
import { vectorIndex } from "@/lib/upstash";
import type { Source } from "@/types";
import type { UIMessage } from "ai";

const FETCH_TOP_K = 20;
const FINAL_TOP_K = 8;
const MIN_RELEVANCE_SCORE = 0.78;
const MAX_CHUNKS_PER_CANONICAL_PAGE = 2;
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
  /^(hi+|hello+|hey+|namaste|good (morning|afternoon|evening)|thanks?|thank you|ok|okay|bye|goodbye)[!.?,\s]*$/i;

const FOLLOWUP_REFERENCE_PATTERN =
  /\b(it|its|that|this|they|them|their|those|there|these|same)\b/i;

const FOLLOWUP_PREFIX_PATTERN =
  /^(and|also|what about|how about|tell me more|more details|explain more|why\??|how\??)\b/i;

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
  const needsPriorContext =
    FOLLOWUP_REFERENCE_PATTERN.test(latest) ||
    FOLLOWUP_PREFIX_PATTERN.test(latest);

  if (previous && needsPriorContext) {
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

/**
 * Runs query embedding + Upstash Vector search and returns deduplicated chunks,
 * a formatted context block for the system prompt, and deduplicated sources.
 */
export async function retrieveRelevantContext(
  messages: UIMessage[],
): Promise<RetrievalResult> {
  const empty: RetrievalResult = { chunks: [], context: undefined, sources: [] };
  const searchQuery = buildSearchQuery(messages);
  if (!searchQuery) {
    return empty;
  }

  try {
    const queryVector = await embedText(searchQuery);
    const wantsProducts = PRODUCT_INTENT_PATTERN.test(searchQuery);

    const [rawMatches, shopRecords] = await Promise.all([
      vectorIndex.query<VectorMetadata>({
        vector: queryVector,
        topK: FETCH_TOP_K,
        includeMetadata: true,
      }),
      wantsProducts
        ? vectorIndex.fetch<VectorMetadata>(
            { prefix: SHOP_VECTOR_ID_PREFIX },
            { includeMetadata: true },
          )
        : Promise.resolve([]),
    ]);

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

    const allowShopBoost =
      wantsProducts &&
      (filtered.length > 0 || EXPLICIT_SREEDHAREEYAM_PRODUCT_PATTERN.test(searchQuery));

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

    const candidates = [...shopChunks, ...filtered];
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
    console.warn("RAG retrieval failed, continuing without retrieved context:", error);
    return empty;
  }
}
