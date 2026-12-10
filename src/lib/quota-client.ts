/**
 * Client-side quota status defaults, header parsers, tooltip formatters, and
 * localized error message mapping shared across chat, STT, and TTS components.
 */
import type { UiStrings } from "@/lib/i18n";

export type RateLimitedFeatureKey = "chat" | "transcribe" | "tts";
export type QuotaReasonKey = "rpm" | "rpd" | "upstream";

export interface QuotaTierSummary {
  id: string;
  label: string;
  configured: boolean;
  available: boolean;
  remainingMinute: number;
  remainingDay: number;
  reason: QuotaReasonKey | null;
}

export interface ClientFeatureAvailability {
  available: boolean;
  retryAfterSeconds: number;
  reason: QuotaReasonKey | null;
  remainingDay?: number;
  activeTierId?: string | null;
  activeProviderLabel?: string | null;
  usingFallback?: boolean;
  tiers?: QuotaTierSummary[];
}

export type ClientFeatureStatusMap = Record<
  RateLimitedFeatureKey,
  ClientFeatureAvailability
>;

export const DEFAULT_FEATURE_STATUS_MAP: ClientFeatureStatusMap = {
  chat: {
    available: true,
    retryAfterSeconds: 0,
    reason: null,
    activeTierId: "gemini-chat",
    activeProviderLabel: "Gemini 3.5 Flash-Lite",
    usingFallback: false,
  },
  transcribe: {
    available: true,
    retryAfterSeconds: 0,
    reason: null,
    activeTierId: "gemini-transcribe",
    activeProviderLabel: "Gemini 3.5 Transcribe",
    usingFallback: false,
  },
  tts: {
    available: true,
    retryAfterSeconds: 0,
    reason: null,
    activeTierId: "gemini-tts-primary",
    activeProviderLabel: "Gemini 3.8 Flash TTS",
    usingFallback: false,
  },
};

function formatRetryWaitLabel(seconds: number): string {
  const secs = Math.max(1, Math.round(seconds));
  return secs >= 60 ? `${Math.ceil(secs / 60)}m` : `${secs}s`;
}

export function formatQuotaDisabledMessage(
  featureLabel: string,
  availability?: ClientFeatureAvailability,
  ui?: Pick<UiStrings, "quotaDisabledToday" | "quotaDisabledWait">,
): string | null {
  if (!availability || availability.available) return null;
  if (availability.reason === "rpd") {
    const tpl =
      ui?.quotaDisabledToday ??
      "This feature is temporarily disabled due to high traffic.";
    return tpl.replace("{feature}", featureLabel);
  }
  const waitLabel = formatRetryWaitLabel(availability.retryAfterSeconds);
  const tpl =
    ui?.quotaDisabledWait ??
    "This feature is temporarily disabled due to high traffic.";
  return tpl.replace("{feature}", featureLabel).replace("{wait}", waitLabel);
}

/**
 * Maps known English server/stream/network error messages into the active UI language.
 */
export function localizeErrorMessage(
  rawMessage: string,
  ui: UiStrings,
): string {
  const raw = rawMessage.trim();
  if (!raw) return ui.genericError;

  if (/failed to fetch|networkerror|load failed/i.test(raw)) {
    return ui.networkLostError;
  }

  if (
    /connection was interrupted before finishing|timed out after \d+ms/i.test(
      raw,
    )
  ) {
    return ui.chatInterruptedError;
  }

  if (/temporarily interrupted or busy/i.test(raw)) {
    return ui.chatServiceBusyError;
  }

  if (/daily\s+(?:capacity|quota)\s+reached/i.test(raw)) {
    return ui.rateLimitDailyError;
  }

  const waitSecondsMatch = raw.match(
    /rate limit reached.*?wait\s+(\d+)\s+seconds?/i,
  );
  if (waitSecondsMatch) {
    const seconds = Number.parseInt(waitSecondsMatch[1] ?? "30", 10) || 30;
    return ui.rateLimitWaitSecondsError.replace(
      "{wait}",
      formatRetryWaitLabel(seconds),
    );
  }

  if (
    /rate limit reached|too many requests|quota exceeded|resource_exhausted/i.test(
      raw,
    )
  ) {
    return ui.rateLimitSoonError;
  }

  if (/safety filters/i.test(raw)) {
    return ui.chatSafetyBlockedError;
  }

  if (/could not be processed/i.test(raw)) {
    return ui.chatBadRequestError;
  }

  if (/enter a question before sending/i.test(raw)) {
    return ui.chatEmptyQuestionError;
  }

  if (/exceeds the .*character limit/i.test(raw)) {
    return ui.chatMessageTooLongError;
  }

  if (/server configuration|is not configured/i.test(raw)) {
    return ui.serviceUnconfiguredError;
  }

  if (/something went wrong while generating/i.test(raw)) {
    return ui.chatGenerateFailedError;
  }

  if (/too large.*under 10\s*mb/i.test(raw)) {
    return ui.voiceAudioTooLargeError;
  }

  if (/unsupported audio format/i.test(raw)) {
    return ui.voiceUnsupportedFormatError;
  }

  if (/no audio recorded/i.test(raw)) {
    return ui.voiceTooShort;
  }

  return raw;
}

/**
 * Formats a concise tooltip stating the active model or why fallback is active.
 */
export function formatModelTooltip(
  availability: ClientFeatureAvailability | undefined,
  defaultModelLabel: string,
  ui?: Pick<UiStrings, "usingModel" | "usingFallbackModel">,
): string {
  const provider = availability?.activeProviderLabel || defaultModelLabel;
  if (availability?.usingFallback) {
    const tpl =
      ui?.usingFallbackModel ??
      "Temporarily using {model} due to high traffic.";
    return tpl.replace("{model}", provider);
  }
  const tpl = ui?.usingModel ?? "Using {model}.";
  return tpl.replace("{model}", provider);
}

/**
 * Parses `X-Feature-*` / `X-Quota-*` / `Retry-After` response headers into client quota state.
 */
export function parseQuotaStatusFromResponse(
  res: Response,
  fallbackSeconds = 60,
): ClientFeatureAvailability | null {
  const availableHeader = res.headers.get("X-Feature-Available");
  const providerHeader = res.headers.get("X-Quota-Provider");
  const tierHeader = res.headers.get("X-Quota-Tier");
  const fallbackHeader = res.headers.get("X-Quota-Using-Fallback");

  if (
    res.status !== 429 &&
    availableHeader !== "0" &&
    availableHeader !== "1" &&
    !providerHeader
  ) {
    return null;
  }

  const available = res.status !== 429 && availableHeader !== "0";
  const reasonRaw = res.headers.get("X-Quota-Reason");
  const reason: QuotaReasonKey | null =
    reasonRaw === "rpm" || reasonRaw === "rpd" || reasonRaw === "upstream"
      ? reasonRaw
      : !available
        ? "rpm"
        : null;

  const parseOptionalInt = (name: string): number | undefined => {
    const raw = res.headers.get(name);
    if (!raw) return undefined;
    const parsed = Number.parseInt(raw, 10);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : undefined;
  };

  const retryRaw = res.headers.get("Retry-After");
  const parsedRetry = retryRaw ? Number.parseInt(retryRaw, 10) : NaN;
  const retryAfterSeconds = !available
    ? Number.isFinite(parsedRetry) && parsedRetry > 0
      ? parsedRetry
      : fallbackSeconds
    : 0;

  const remainingDay = parseOptionalInt("X-Quota-Remaining-Day");

  return {
    available,
    retryAfterSeconds,
    reason,
    ...(tierHeader ? { activeTierId: tierHeader } : {}),
    ...(providerHeader ? { activeProviderLabel: providerHeader } : {}),
    ...(fallbackHeader === "1" || fallbackHeader === "0"
      ? { usingFallback: fallbackHeader === "1" }
      : {}),
    ...(remainingDay !== undefined ? { remainingDay } : {}),
  };
}
