/**
 * Shared error types and classification helpers for RAG retrieval and /api/chat (D18).
 * Maps provider errors (rate limits, timeouts, auth failures, invalid inputs)
 * to safe, actionable user messages and appropriate HTTP status codes.
 */

export type ChatErrorCode =
  | "BAD_REQUEST"
  | "MESSAGE_TOO_LONG"
  | "RATE_LIMITED"
  | "UPSTREAM_UNAVAILABLE"
  | "SERVICE_UNCONFIGURED"
  | "INTERNAL_ERROR";

export interface ClassifiedChatError {
  status: number;
  code: ChatErrorCode;
  message: string;
  retryAfterSeconds?: number;
}

export class ChatApiError extends Error {
  readonly status: number;
  readonly code: ChatErrorCode;
  readonly retryAfterSeconds?: number;

  constructor(
    message: string,
    options: {
      status: number;
      code: ChatErrorCode;
      retryAfterSeconds?: number;
    },
  ) {
    super(message);
    this.name = "ChatApiError";
    this.status = options.status;
    this.code = options.code;
    this.retryAfterSeconds = options.retryAfterSeconds;
  }
}

function getNumericStatus(err: unknown): number | undefined {
  if (!err || typeof err !== "object") return undefined;
  const record = err as Record<string, unknown>;

  for (const key of ["statusCode", "status"] as const) {
    if (typeof record[key] === "number" && Number.isFinite(record[key])) {
      return record[key];
    }
  }

  if (record.response && typeof record.response === "object") {
    const respStatus = (record.response as Record<string, unknown>).status;
    if (typeof respStatus === "number" && Number.isFinite(respStatus)) {
      return respStatus;
    }
  }

  if (record.cause) {
    return getNumericStatus(record.cause);
  }

  return undefined;
}

function getRawErrorText(err: unknown): string {
  if (err instanceof Error) {
    const causeMsg =
      err.cause instanceof Error ? ` ${err.cause.message}` : "";
    return `${err.name} ${err.message}${causeMsg}`;
  }
  if (typeof err === "string") return err;
  try {
    return JSON.stringify(err);
  } catch {
    return String(err);
  }
}

export function isAuthConfigError(err: unknown): boolean {
  if (err instanceof ChatApiError) {
    return err.code === "SERVICE_UNCONFIGURED";
  }
  const status = getNumericStatus(err);
  if (status === 401 || status === 403) return true;
  const text = getRawErrorText(err);
  return /api_key_invalid|invalid api key|permission_denied|unauthorized|forbidden|is not set|must be set/i.test(
    text,
  );
}

export function isRateLimitError(err: unknown): boolean {
  if (err instanceof ChatApiError) {
    return err.code === "RATE_LIMITED";
  }
  const status = getNumericStatus(err);
  if (status === 429) return true;
  const text = getRawErrorText(err);
  return /\b429\b|resource_exhausted|quota exceeded|rate.?limit|too many requests/i.test(
    text,
  );
}

export function isDailyQuotaError(err: unknown): boolean {
  const text = getRawErrorText(err);
  return /per\s*day|requests?\s*per\s*day|perday|daily|\brpd\b/i.test(text);
}

export function extractRetryAfterSeconds(err: unknown): number | undefined {
  if (err instanceof ChatApiError && err.retryAfterSeconds !== undefined) {
    return err.retryAfterSeconds;
  }

  if (err && typeof err === "object") {
    const record = err as Record<string, unknown>;
    const headersObj = record.headers;
    if (headersObj && typeof headersObj === "object") {
      const getter = (headersObj as { get?: unknown }).get;
      const rawHeader =
        typeof getter === "function"
          ? (getter as (name: string) => unknown).call(
              headersObj,
              "retry-after",
            )
          : (headersObj as Record<string, unknown>)["retry-after"];
      if (typeof rawHeader === "string" && /^\d+$/.test(rawHeader.trim())) {
        const parsed = Number.parseInt(rawHeader.trim(), 10);
        if (Number.isFinite(parsed) && parsed > 0) return parsed;
      }
    }
  }

  const text = getRawErrorText(err);
  const hmsMatch = text.match(
    /retry\s*(?:in|after)\s*(?:(\d+)h)?(?:(\d+)m)?(?:([\d.]+)s)?/i,
  );
  if (hmsMatch && (hmsMatch[1] || hmsMatch[2] || hmsMatch[3])) {
    const hours = Number.parseInt(hmsMatch[1] || "0", 10) || 0;
    const mins = Number.parseInt(hmsMatch[2] || "0", 10) || 0;
    const secs = Number.parseFloat(hmsMatch[3] || "0") || 0;
    const total = Math.ceil(hours * 3600 + mins * 60 + secs);
    if (total > 0) return total;
  }
  return undefined;
}

/**
 * Classifies unknown server or provider exceptions into user-safe HTTP responses.
 */
export function classifyChatError(err: unknown): ClassifiedChatError {
  if (err instanceof ChatApiError) {
    return {
      status: err.status,
      code: err.code,
      message: err.message,
      ...(err.retryAfterSeconds !== undefined
        ? { retryAfterSeconds: err.retryAfterSeconds }
        : {}),
    };
  }

  if (isRateLimitError(err)) {
    const retryAfterSeconds = extractRetryAfterSeconds(err);
    const isDaily = isDailyQuotaError(err);
    return {
      status: 429,
      code: "RATE_LIMITED",
      message: isDaily
        ? "Daily quota reached due to high traffic — please check back after the daily reset."
        : "Rate limit reached — too many requests right now. Please wait a few seconds and retry.",
      ...(retryAfterSeconds !== undefined ? { retryAfterSeconds } : {}),
    };
  }

  if (isAuthConfigError(err)) {
    return {
      status: 503,
      code: "SERVICE_UNCONFIGURED",
      message:
        "The assistant service is currently unavailable due to server configuration.",
    };
  }

  const status = getNumericStatus(err);
  const text = getRawErrorText(err);

  if (
    status === 502 ||
    status === 503 ||
    status === 504 ||
    /timed?\s*out|etimedout|econnreset|econnrefused|enotfound|fetch failed|apiconnectionerror|overloaded|service unavailable|\b503\b|\b504\b/i.test(
      text,
    )
  ) {
    return {
      status: 503,
      code: "UPSTREAM_UNAVAILABLE",
      message:
        "The AI service is temporarily busy or unreachable. Please try again in a moment.",
    };
  }

  if (
    status === 400 ||
    /invalid_argument|context.?length|token limit|safety|blocked/i.test(text)
  ) {
    return {
      status: 400,
      code: "BAD_REQUEST",
      message:
        "That request could not be processed. Please rephrase your question and try again.",
    };
  }

  return {
    status: 500,
    code: "INTERNAL_ERROR",
    message:
      "Something went wrong while generating your response. Please retry.",
  };
}
