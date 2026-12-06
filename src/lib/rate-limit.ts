/**
 * Lightweight sliding-window per-client rate limiter for API routes (D18).
 * Bounds request bursts on free-tier LLM and vector quotas while pruning stale keys.
 */

const MAX_TRACKED_KEYS = 1000;
const requestTimestamps = new Map<string, number[]>();

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export const DEFAULT_RATE_LIMIT_MAX = 20;
export const DEFAULT_RATE_LIMIT_WINDOW_MS = 60_000;

export interface RateLimitOptions {
  maxRequests?: number;
  windowMs?: number;
  now?: number;
}

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  retryAfterSeconds: number;
}

/**
 * Extracts a best-effort client identifier from standard proxy headers.
 */
export function getClientIdentifier(request: Request): string {
  const forwardedFor = request.headers.get("x-forwarded-for");
  if (forwardedFor) {
    const firstIp = forwardedFor.split(",")[0]?.trim();
    if (firstIp) return firstIp;
  }

  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;

  const cfIp = request.headers.get("cf-connecting-ip")?.trim();
  if (cfIp) return cfIp;

  return "anonymous";
}

function pruneStaleEntries(cutoff: number) {
  for (const [key, timestamps] of requestTimestamps) {
    const active = timestamps.filter((ts) => ts > cutoff);
    if (active.length === 0) {
      requestTimestamps.delete(key);
    } else {
      requestTimestamps.set(key, active);
    }
  }
}

/**
 * Checks whether a caller within `windowMs` stays at or below `maxRequests`.
 * Records the timestamp only when the request is allowed.
 */
export function checkRateLimit(
  clientKey: string,
  options: RateLimitOptions = {},
): RateLimitResult {
  const limit =
    options.maxRequests && options.maxRequests > 0
      ? options.maxRequests
      : parsePositiveInt(
          process.env.CHAT_RATE_LIMIT_MAX,
          DEFAULT_RATE_LIMIT_MAX,
        );
  const windowMs =
    options.windowMs && options.windowMs > 0
      ? options.windowMs
      : parsePositiveInt(
          process.env.CHAT_RATE_LIMIT_WINDOW_MS,
          DEFAULT_RATE_LIMIT_WINDOW_MS,
        );
  const now = options.now ?? Date.now();
  const cutoff = now - windowMs;

  if (requestTimestamps.size >= MAX_TRACKED_KEYS && !requestTimestamps.has(clientKey)) {
    pruneStaleEntries(cutoff);
    if (requestTimestamps.size >= MAX_TRACKED_KEYS) {
      const oldestKey = requestTimestamps.keys().next().value;
      if (oldestKey !== undefined) requestTimestamps.delete(oldestKey);
    }
  }

  const existing = (requestTimestamps.get(clientKey) ?? []).filter(
    (ts) => ts > cutoff,
  );

  if (existing.length >= limit) {
    requestTimestamps.set(clientKey, existing);
    const oldestInWindow = existing[0] ?? now;
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((oldestInWindow + windowMs - now) / 1000),
    );
    return {
      allowed: false,
      limit,
      remaining: 0,
      retryAfterSeconds,
    };
  }

  existing.push(now);
  requestTimestamps.set(clientKey, existing);

  return {
    allowed: true,
    limit,
    remaining: Math.max(0, limit - existing.length),
    retryAfterSeconds: 0,
  };
}

/**
 * Clears in-memory rate-limit state (intended for tests).
 */
export function resetRateLimitStore(): void {
  requestTimestamps.clear();
}
