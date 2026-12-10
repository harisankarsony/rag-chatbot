/**
 * Text-to-speech endpoint (/api/tts).
 * Strips markdown into speakable text, selects an available Gemini TTS tier with
 * primary-to-fallback failover, awaits the first PCM audio chunk before committing
 * the HTTP 200 stream, and streams raw 24 kHz mono 16-bit PCM frames to the browser.
 */

import {
  ChatApiError,
  classifyChatError,
  extractRetryAfterSeconds,
  isAuthConfigError,
  isDailyQuotaError,
  isRateLimitError,
} from "@/lib/chat-errors";
import {
  getGeminiTtsModels,
  openSpeechStream,
  type SpeechPcmStream,
} from "@/lib/gemini";
import { getLanguageOption } from "@/lib/languages";
import {
  buildFeatureQuotaHeaders,
  consumeTierQuota,
  getConfiguredFeatureTiers,
  getFeatureAvailability,
  hasAnyConfiguredTier,
  markTierRateLimited,
  type ProviderTierId,
} from "@/lib/rate-limit";
import { stripMarkdownForSpeech, truncateForSpeech } from "@/lib/speech";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_RAW_TTS_CHARS = 20_000;

async function openTtsTierStream(
  tierId: ProviderTierId,
  params: {
    spokenText: string;
    languageName?: string;
    signal: AbortSignal;
  },
): Promise<SpeechPcmStream> {
  const { primary, fallback } = getGeminiTtsModels();

  if (tierId === "gemini-tts-fallback" && fallback) {
    return openSpeechStream(params.spokenText, {
      model: fallback,
      languageName: params.languageName,
      signal: params.signal,
    });
  }
  return openSpeechStream(params.spokenText, {
    model: primary,
    languageName: params.languageName,
    signal: params.signal,
  });
}

export async function POST(request: Request) {
  const upstreamAbort = new AbortController();
  const handleClientAbort = () => upstreamAbort.abort();
  request.signal.addEventListener("abort", handleClientAbort, { once: true });

  try {
    if (!hasAnyConfiguredTier("tts")) {
      throw new ChatApiError(
        "GOOGLE_GENERATIVE_AI_API_KEY is not configured.",
        {
          status: 503,
          code: "SERVICE_UNCONFIGURED",
        },
      );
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
      throw new ChatApiError(
        "Please provide non-empty text for audio playback.",
        {
          status: 400,
          code: "BAD_REQUEST",
        },
      );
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

    const rawLanguage =
      rawBody && typeof rawBody === "object"
        ? (rawBody as { language?: unknown }).language
        : undefined;
    const langOption = getLanguageOption(
      typeof rawLanguage === "string" ? rawLanguage : undefined,
    );

    const configuredTiers = getConfiguredFeatureTiers("tts");

    let speechStream: SpeechPcmStream | null = null;
    let servedByLabel = "";
    let servedByTierId: ProviderTierId | null = null;
    let lastError: unknown = null;

    for (let i = 0; i < configuredTiers.length; i++) {
      const tierId = configuredTiers[i];
      const hasNextTier = i < configuredTiers.length - 1;
      const tierQuota = await consumeTierQuota(tierId, 1);
      if (!tierQuota.allowed) continue;

      try {
        speechStream = await openTtsTierStream(tierId, {
          spokenText,
          languageName:
            langOption.id !== "auto" ? langOption.promptName : undefined,
          signal: upstreamAbort.signal,
        });
        servedByLabel = tierQuota.label;
        servedByTierId = tierId;
        break;
      } catch (err: unknown) {
        if ((err as { name?: string })?.name === "AbortError") {
          throw err;
        }
        lastError = err;

        if (isRateLimitError(err)) {
          await markTierRateLimited(tierId, {
            isDaily: isDailyQuotaError(err),
            retryAfterSeconds: extractRetryAfterSeconds(err),
          });
          console.warn(
            `TTS tier "${tierId}" hit rate limit; trying next fallback tier.`,
          );
          continue;
        }

        if (isAuthConfigError(err)) {
          await markTierRateLimited(tierId, { retryAfterSeconds: 300 });
          console.warn(`TTS tier "${tierId}" auth/config failed:`, err);
          continue;
        }

        const classified = classifyChatError(err);
        if (classified.code !== "BAD_REQUEST" && hasNextTier) {
          await markTierRateLimited(tierId, { retryAfterSeconds: 60 });
          console.warn(
            `TTS tier "${tierId}" failed (${classified.code}); trying Tier 2 fallback.`,
            err,
          );
          continue;
        }

        throw err;
      }
    }

    if (!speechStream) {
      if (lastError) {
        throw lastError;
      }

      const availability = await getFeatureAvailability("tts");
      const waitNotice =
        availability.reason === "rpd"
          ? "Voice playback is disabled for today due to high traffic."
          : `Voice playback is temporarily paused due to high traffic — available in ${availability.retryAfterSeconds}s.`;

      return new Response(
        JSON.stringify({
          error: waitNotice,
          code: "RATE_LIMITED",
          reason: availability.reason,
          retryAfterSeconds: availability.retryAfterSeconds,
        }),
        {
          status: 429,
          headers: {
            "Content-Type": "application/json",
            ...buildFeatureQuotaHeaders(availability),
          },
        },
      );
    }

    // Pull the first PCM chunk before sending response headers so tier failures can still
    // fail over or return structured 429/5xx JSON instead of corrupting an audio stream.
    const activeStream = speechStream;
    let sentFirstChunk = false;

    const body = new ReadableStream<Uint8Array>({
      async pull(controller) {
        try {
          if (!sentFirstChunk) {
            sentFirstChunk = true;
            controller.enqueue(activeStream.firstChunk);
            return;
          }

          const nextChunk = await activeStream.pullNextChunk();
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
          if (servedByTierId && isRateLimitError(err)) {
            await markTierRateLimited(servedByTierId, {
              isDaily: isDailyQuotaError(err),
              retryAfterSeconds: extractRetryAfterSeconds(err),
            }).catch(() => {});
          }
          console.error("API /api/tts stream chunk error:", err);
          upstreamAbort.abort();
          if (sentFirstChunk) {
            // HTTP 200 chunked response is already streaming audio; close cleanly
            // instead of erroring the stream (prevents ERR_INCOMPLETE_CHUNKED_ENCODING).
            controller.close();
            return;
          }
          controller.error(err);
        }
      },
      cancel() {
        request.signal.removeEventListener("abort", handleClientAbort);
        upstreamAbort.abort();
      },
    });

    const availability = await getFeatureAvailability("tts");

    return new Response(body, {
      status: 200,
      headers: {
        "Content-Type": `audio/l16; rate=${activeStream.sampleRate}; channels=${activeStream.channels}`,
        "X-Audio-Sample-Rate": String(activeStream.sampleRate),
        "X-Audio-Channels": String(activeStream.channels),
        "X-Served-By-Provider": servedByLabel,
        "Cache-Control": "no-store",
        ...buildFeatureQuotaHeaders(availability),
      },
    });
  } catch (error: unknown) {
    request.signal.removeEventListener("abort", handleClientAbort);
    const classified = classifyChatError(error);
    console.error(`API /api/tts error [${classified.code}]:`, error);

    const availability = await getFeatureAvailability("tts");
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      ...buildFeatureQuotaHeaders(availability),
    };

    const retryAfter =
      classified.code === "RATE_LIMITED" && !availability.available
        ? availability.retryAfterSeconds
        : classified.retryAfterSeconds;
    const reason =
      classified.code === "RATE_LIMITED" && !availability.available
        ? availability.reason ?? "upstream"
        : undefined;

    return new Response(
      JSON.stringify({
        error: classified.message,
        code: classified.code,
        ...(reason ? { reason } : {}),
        ...(retryAfter !== undefined ? { retryAfterSeconds: retryAfter } : {}),
      }),
      {
        status: classified.status,
        headers,
      },
    );
  }
}
