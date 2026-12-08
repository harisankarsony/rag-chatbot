import {
  ChatApiError,
  classifyChatError,
  isDailyQuotaError,
} from "@/lib/chat-errors";
import { transcribeAudio } from "@/lib/gemini";
import { getLanguageOption } from "@/lib/languages";
import {
  buildFeatureQuotaHeaders,
  consumeFeatureQuota,
  markFeatureRateLimited,
} from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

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
    if (!process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim()) {
      throw new ChatApiError("GOOGLE_GENERATIVE_AI_API_KEY is not configured.", {
        status: 503,
        code: "SERVICE_UNCONFIGURED",
      });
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
    const quota = consumeFeatureQuota("transcribe");

    if (!quota.allowed) {
      const waitNotice =
        quota.reason === "rpd"
          ? "Voice input is disabled for today due to high traffic. Please type your question."
          : `Voice input is temporarily paused due to high traffic — available in ${quota.retryAfterSeconds}s.`;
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

    const rawLanguage = formData.get("language");
    const langOption = getLanguageOption(
      typeof rawLanguage === "string" ? rawLanguage : undefined,
    );

    const arrayBuffer = await audio.arrayBuffer();
    const base64Audio = Buffer.from(arrayBuffer).toString("base64");

    const transcript = await transcribeAudio(
      base64Audio,
      mimeType,
      langOption.transcribeCode,
    );

    return new Response(JSON.stringify({ transcript }), {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
        ...buildFeatureQuotaHeaders(quota),
      },
    });
  } catch (error: unknown) {
    const classified = classifyChatError(error);
    console.error(`API /api/transcribe error [${classified.code}]:`, error);

    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    let retryAfter = classified.retryAfterSeconds;
    let reason: string | undefined;
    if (classified.code === "RATE_LIMITED") {
      const isDaily = isDailyQuotaError(error);
      retryAfter = markFeatureRateLimited("transcribe", {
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
        ...(retryAfter !== undefined ? { retryAfterSeconds: retryAfter } : {}),
      }),
      {
        status: classified.status,
        headers,
      },
    );
  }
}
