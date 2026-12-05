import { ChatApiError } from "@/lib/chat-errors";
import { GoogleGenerativeAI, type EmbedContentRequest } from "@google/generative-ai";

interface DimensionalEmbedRequest extends EmbedContentRequest {
  outputDimensionality?: number;
}

const EMBED_TIMEOUT_MS = 8_000;
let cachedGenAI: GoogleGenerativeAI | null = null;

export function getGenAI(): GoogleGenerativeAI {
  const apiKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim();
  if (!apiKey) {
    throw new ChatApiError("GOOGLE_GENERATIVE_AI_API_KEY is not set", {
      status: 503,
      code: "SERVICE_UNCONFIGURED",
    });
  }
  if (!cachedGenAI) {
    cachedGenAI = new GoogleGenerativeAI(apiKey);
  }
  return cachedGenAI;
}

async function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  label: string,
): Promise<T> {
  let timerId: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timerId = setTimeout(
          () => reject(new Error(`${label} timed out after ${timeoutMs}ms`)),
          timeoutMs,
        );
      }),
    ]);
  } finally {
    if (timerId !== undefined) clearTimeout(timerId);
  }
}

/**
 * Generates a 768-dimensional embedding vector for the given text
 * using Gemini gemini-embedding-001 with outputDimensionality=768.
 */
export async function embedText(text: string): Promise<number[]> {
  const model = getGenAI().getGenerativeModel({ model: "gemini-embedding-001" });
  const request: DimensionalEmbedRequest = {
    content: { role: "user", parts: [{ text }] },
    outputDimensionality: 768,
  };
  const result = await withTimeout(
    model.embedContent(request),
    EMBED_TIMEOUT_MS,
    "Gemini embedContent",
  );
  const values = result?.embedding?.values;
  if (!values || values.length === 0) {
    throw new Error("Gemini embedContent returned an empty embedding vector");
  }
  return values;
}
