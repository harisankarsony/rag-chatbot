import { ChatApiError } from "@/lib/chat-errors";
import { Index } from "@upstash/vector";

let cachedIndex: Index | null = null;

/**
 * Returns the lazily initialized Upstash Vector index client.
 * Metadata shape: { text, source, title, chunkIndex }
 */
export function getVectorIndex(): Index {
  const url = process.env.UPSTASH_VECTOR_REST_URL?.trim();
  const token = process.env.UPSTASH_VECTOR_REST_TOKEN?.trim();

  if (!url || !token) {
    throw new ChatApiError(
      "UPSTASH_VECTOR_REST_URL and UPSTASH_VECTOR_REST_TOKEN must be set",
      {
        status: 503,
        code: "SERVICE_UNCONFIGURED",
      },
    );
  }

  if (!cachedIndex) {
    cachedIndex = new Index({
      url,
      token,
    });
  }

  return cachedIndex;
}
