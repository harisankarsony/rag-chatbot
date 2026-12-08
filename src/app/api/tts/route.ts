import {
  ChatApiError,
  classifyChatError,
  isDailyQuotaError,
} from "@/lib/chat-errors";
import { openSpeechStream } from "@/lib/gemini";
import {
  buildFeatureQuotaHeaders,
  consumeFeatureQuota,
  markFeatureRateLimited,
} from "@/lib/rate-limit";
import { stripMarkdownForSpeech, truncateForSpeech } from "@/lib/speech";

export const dynamic = "force-dynamic";

const MAX_RAW_TTS_CHARS = 20_000;

export async function POST(request: Request) {
  const upstreamAbort = new AbortController();
  const handleClientAbort = () => upstreamAbort.abort();
  request.signal.addEventListener("abort", handleClientAbort, { once: true });

  try {
    if (!process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim()) {
      throw new ChatApiError("GOOGLE_GENERATIVE_AI_API_KEY is not configured.", {
        status: 503,
        code: "SERVICE_UNCONFIGURED",
      });
    }

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      throw new ChatApiError("Invalid JSON request body.", {
        status: 400,
        code: "BAD_REQUEST",
      });
    }

    const rawText =
      rawBody && typeof rawBody === "object"
        ? (rawBody as { text?: unknown }).text
        : undefined;

    if (typeof rawText !== "string" || !rawText.trim()) {
      throw new ChatApiError("Please provide non-empty text for audio playback.", {
        status: 400,
        code: "BAD_REQUEST",
      });
    }

    if (rawText.length > MAX_RAW_TTS_CHARS) {
      throw new ChatApiError("Text is too long to synthesize as audio.", {
        status: 400,
        code: "MESSAGE_TOO_LONG",
      });
    }

    const cleaned = stripMarkdownForSpeech(rawText);
    const spokenText = truncateForSpeech(cleaned);
    if (!spokenText) {
      throw new ChatApiError("No readable text available for audio playback.", {
        status: 400,
        code: "BAD_REQUEST",
      });
    }

    const quota = consumeFeatureQuota("tts");

    if (!quota.allowed) {
      const waitNotice =
        quota.reason === "rpd"
          ? "Voice playback is disabled for today due to high traffic."
          : `Voice playback is temporarily paused due to high traffic — available in ${quota.retryAfterSeconds}s.`;
      return new Response(
        JSON.stringify({
          error: waitNotice,
          code: "RATE_LIMITED",
          reason: quota.reason,
          retryAfterSeconds: quota.retryAfterSeconds,
        }),
        {
          status: 429,
          headers: {
            "Content-Type": "application/json",
            ...buildFeatureQuotaHeaders(quota),
          },
        },
      );
    }

    const speechStream = await openSpeechStream(spokenText, upstreamAbort.signal);
    let sentFirstChunk = false;

    const body = new ReadableStream<Uint8Array>({
      async pull(controller) {
        try {
          if (!sentFirstChunk) {
            sentFirstChunk = true;
            controller.enqueue(speechStream.firstChunk);
            return;
          }

          const nextChunk = await speechStream.pullNextChunk();
          if (!nextChunk) {
            controller.close();
            request.signal.removeEventListener("abort", handleClientAbort);
            return;
          }
          controller.enqueue(nextChunk);
        } catch (err) {
          request.signal.removeEventListener("abort", handleClientAbort);
          if ((err as { name?: string })?.name === "AbortError") {
            controller.close();
            return;
          }
          console.error("API /api/tts stream chunk error:", err);
          controller.error(err);
        }
      },
      cancel() {
        request.signal.removeEventListener("abort", handleClientAbort);
        upstreamAbort.abort();
      },
    });

    return new Response(body, {
      status: 200,
      headers: {
        "Content-Type": `audio/l16; rate=${speechStream.sampleRate}; channels=${speechStream.channels}`,
        "X-Audio-Sample-Rate": String(speechStream.sampleRate),
        "X-Audio-Channels": String(speechStream.channels),
        "Cache-Control": "no-store",
        ...buildFeatureQuotaHeaders(quota),
      },
    });
  } catch (error: unknown) {
    request.signal.removeEventListener("abort", handleClientAbort);
    const classified = classifyChatError(error);
    console.error(`API /api/tts error [${classified.code}]:`, error);

    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    let retryAfter = classified.retryAfterSeconds;
    let reason: string | undefined;
    if (classified.code === "RATE_LIMITED") {
      const isDaily = isDailyQuotaError(error);
      retryAfter = markFeatureRateLimited("tts", {
        isDaily,
        retryAfterSeconds: retryAfter,
      });
      reason = isDaily ? "rpd" : "upstream";
      headers["Retry-After"] = String(retryAfter);
      headers["X-Feature-Available"] = "0";
      headers["X-Quota-Reason"] = reason;
    }

    return new Response(
      JSON.stringify({
        error: classified.message,
        code: classified.code,
        ...(reason ? { reason } : {}),
        ...(retryAfter !== undefined
          ? { retryAfterSeconds: retryAfter }
          : {}),
      }),
      {
        status: classified.status,
        headers,
      },
    );
  }
}
