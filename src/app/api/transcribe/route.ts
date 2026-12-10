/**
 * Speech-to-text endpoint (/api/transcribe).
 * Validates uploaded audio clips, transcribes via Gemini 3.5 Transcribe without forcing
 * an explicit language bias, detects the spoken language, normalizes romanized Indic
 * output back into native script when needed, and attaches live quota headers.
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
  detectLanguageWithGemini,
  normalizeTranscriptScript,
  transcribeAudio,
} from "@/lib/gemini";
import { detectLanguageFromText } from "@/lib/language-detect";
import { getLanguageOption } from "@/lib/languages";
import {
  buildFeatureQuotaHeaders,
  consumeTierQuota,
  getConfiguredFeatureTiers,
  getFeatureAvailability,
  hasAnyConfiguredTier,
  markTierRateLimited,
} from "@/lib/rate-limit";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_AUDIO_BYTES = 10 * 1024 * 1024; // 10 MB cap per recording

const SUPPORTED_AUDIO_MIMES = new Set([
  "audio/wav",
  "audio/mp3",
  "audio/aiff",
  "audio/aac",
  "audio/ogg",
  "audio/flac",
  "audio/mpeg",
  "audio/m4a",
  "audio/l16",
  "audio/opus",
  "audio/alaw",
  "audio/mulaw",
  "audio/webm",
]);

/** Maps browser MediaRecorder MIME variants to Gemini-accepted audio MIME types. */
function normalizeAudioMimeType(rawType: string): string {
  const base = rawType.split(";")[0]?.trim().toLowerCase() ?? "";
  if (!base) return "audio/webm";
  if (base === "audio/mp4" || base === "audio/x-m4a" || base === "video/mp4") {
    return "audio/m4a";
  }
  if (base === "audio/x-wav" || base === "audio/wave") {
    return "audio/wav";
  }
  if (SUPPORTED_AUDIO_MIMES.has(base)) {
    return base;
  }
  throw new ChatApiError(
    `Unsupported audio format "${base}". Please try another browser or microphone.`,
    {
      status: 400,
      code: "BAD_REQUEST",
    },
  );
}

export async function POST(request: Request) {
  try {
    if (!hasAnyConfiguredTier("transcribe")) {
      throw new ChatApiError(
        "Voice transcription service is not configured (set GOOGLE_GENERATIVE_AI_API_KEY).",
        {
          status: 503,
          code: "SERVICE_UNCONFIGURED",
        },
      );
    }

    let formData: FormData;
    try {
      formData = await request.formData();
    } catch {
      throw new ChatApiError("Invalid multipart audio upload.", {
        status: 400,
        code: "BAD_REQUEST",
      });
    }

    const audio = formData.get("audio");
    if (!(audio instanceof Blob) || audio.size === 0) {
      throw new ChatApiError("No audio recorded. Please try again.", {
        status: 400,
        code: "BAD_REQUEST",
      });
    }

    if (audio.size > MAX_AUDIO_BYTES) {
      throw new ChatApiError(
        "Audio recording is too large. Please keep voice clips under 10 MB.",
        {
          status: 400,
          code: "BAD_REQUEST",
        },
      );
    }

    const mimeType = normalizeAudioMimeType(audio.type);
    const rawLanguage = formData.get("language");
    const hintOption = getLanguageOption(
      typeof rawLanguage === "string" ? rawLanguage : undefined,
    );
    const fallbackHint = hintOption.id !== "auto" ? hintOption.id : "en";

    const arrayBuffer = await audio.arrayBuffer();
    const base64Audio = Buffer.from(arrayBuffer).toString("base64");
    const configuredTiers = getConfiguredFeatureTiers("transcribe");

    let lastError: unknown = null;

    for (const tierId of configuredTiers) {
      const tierQuota = await consumeTierQuota(tierId, 1);
      if (!tierQuota.allowed) continue;

      try {
        // Run Gemini 3.5 Transcribe without forcing the selected UI language so
        // spoken input in any language is captured accurately and never mistranscribed.
        let transcript = await transcribeAudio(base64Audio, mimeType);

        const textDetected = transcript.trim()
          ? detectLanguageFromText(transcript)
          : null;

        let detectedLanguage = fallbackHint;
        if (textDetected) {
          detectedLanguage = textDetected;
        } else if (transcript.trim()) {
          try {
            detectedLanguage = await detectLanguageWithGemini(
              transcript,
              fallbackHint,
            );
          } catch (detectErr) {
            console.warn("Gemini STT language detection skipped:", detectErr);
            detectedLanguage = fallbackHint;
          }
        }

        // Convert romanized Indic transcripts (e.g. Manglish/Hinglish) back to native
        // script only when heuristic detection confirms the spoken language.
        const targetOption = getLanguageOption(detectedLanguage);
        if (
          targetOption.id !== "auto" &&
          targetOption.id !== "en" &&
          targetOption.scriptPattern &&
          transcript.trim() &&
          !targetOption.scriptPattern.test(transcript) &&
          textDetected === targetOption.id
        ) {
          try {
            transcript = await normalizeTranscriptScript(
              transcript,
              targetOption.promptName,
            );
          } catch (normErr) {
            console.warn(
              `Transcript script normalization skipped (${targetOption.id}):`,
              normErr,
            );
          }
        }

        const availability = await getFeatureAvailability("transcribe");
        return new Response(
          JSON.stringify({
            transcript,
            provider: tierQuota.label,
            detectedLanguage,
          }),
          {
            status: 200,
            headers: {
              "Content-Type": "application/json",
              "Cache-Control": "no-store",
              "X-Served-By-Provider": tierQuota.label,
              "X-Detected-Language": detectedLanguage,
              ...buildFeatureQuotaHeaders(availability),
            },
          },
        );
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
          console.warn(`STT tier "${tierId}" hit rate limit.`);
          continue;
        }

        if (isAuthConfigError(err)) {
          await markTierRateLimited(tierId, { retryAfterSeconds: 300 });
          console.warn(`STT tier "${tierId}" auth/config failed:`, err);
          continue;
        }

        throw err;
      }
    }

    if (lastError) {
      throw lastError;
    }

    const availability = await getFeatureAvailability("transcribe");
    const waitNotice =
      availability.reason === "rpd"
        ? "Voice input is disabled for today due to high traffic. Please type your question."
        : `Voice input is temporarily paused due to high traffic — available in ${availability.retryAfterSeconds}s.`;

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
  } catch (error: unknown) {
    const classified = classifyChatError(error);
    console.error(`API /api/transcribe error [${classified.code}]:`, error);

    const availability = await getFeatureAvailability("transcribe");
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
