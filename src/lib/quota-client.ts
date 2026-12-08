export type RateLimitedFeatureKey = "chat" | "transcribe" | "tts";
export type QuotaReasonKey = "rpm" | "rpd" | "upstream";

export interface ClientFeatureAvailability {
  available: boolean;
  retryAfterSeconds: number;
  reason: QuotaReasonKey | null;
}

export type ClientFeatureStatusMap = Record<
  RateLimitedFeatureKey,
  ClientFeatureAvailability
>;

export const DEFAULT_FEATURE_STATUS_MAP: ClientFeatureStatusMap = {
  chat: { available: true, retryAfterSeconds: 0, reason: null },
  transcribe: { available: true, retryAfterSeconds: 0, reason: null },
  tts: { available: true, retryAfterSeconds: 0, reason: null },
};

export function formatQuotaDisabledMessage(
  featureLabel: string,
  availability?: ClientFeatureAvailability,
): string | null {
  if (!availability || availability.available) return null;
  if (availability.reason === "rpd") {
    return `${featureLabel} temporarily disabled for today due to high traffic.`;
  }
  const secs = Math.max(1, availability.retryAfterSeconds);
  const waitLabel =
    secs >= 60 ? `${Math.ceil(secs / 60)}m` : `${secs}s`;
  return `${featureLabel} temporarily disabled due to high traffic (try again in ${waitLabel}).`;
}

export function parseQuotaStatusFromResponse(
  res: Response,
  fallbackSeconds = 60,
): ClientFeatureAvailability | null {
  const availableHeader = res.headers.get("X-Feature-Available");
  if (
    res.status !== 429 &&
    availableHeader !== "0" &&
    availableHeader !== "1"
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
  const retryRaw = res.headers.get("Retry-After");
  const parsedRetry = retryRaw ? Number.parseInt(retryRaw, 10) : NaN;
  const retryAfterSeconds = !available
    ? Number.isFinite(parsedRetry) && parsedRetry > 0
      ? parsedRetry
      : fallbackSeconds
    : 0;

  return { available, retryAfterSeconds, reason };
}
