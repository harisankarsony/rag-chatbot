/**
 * Env-configurable project-wide Gemini model quota limiter (D18 / Multimodal Quotas).
 * Tracks rolling 60-second RPM windows, Pacific-midnight RPD counters, and upstream
 * HTTP 429 cooldowns per Gemini feature (`chat`, `transcribe`, `tts`).
 */

export type RateLimitedFeature = "chat" | "transcribe" | "tts";
export type QuotaBlockReason = "rpm" | "rpd" | "upstream";

export interface FeatureAvailability {
  feature: RateLimitedFeature;
  available: boolean;
  remainingMinute: number;
  remainingDay: number;
  retryAfterSeconds: number;
  reason: QuotaBlockReason | null;
}

export interface FeatureQuotaResult {
  allowed: boolean;
  feature: RateLimitedFeature;
  limit: number;
  remaining: number;
  dailyRemaining: number;
  retryAfterSeconds: number;
  reason: QuotaBlockReason | null;
  availableAfter: boolean;
}

interface FeatureDefaults {
  rpmEnv: string;
  rpdEnv: string;
  defaultRpm: number;
  defaultRpd: number;
}

const FEATURE_DEFAULTS: Record<RateLimitedFeature, FeatureDefaults> = {
  chat: {
    rpmEnv: "GEMINI_CHAT_RPM",
    rpdEnv: "GEMINI_CHAT_RPD",
    defaultRpm: 15,
    defaultRpd: 500,
  },
  transcribe: {
    rpmEnv: "GEMINI_TRANSCRIBE_RPM",
    rpdEnv: "GEMINI_TRANSCRIBE_RPD",
    defaultRpm: 3,
    defaultRpd: 25,
  },
  tts: {
    rpmEnv: "GEMINI_TTS_RPM",
    rpdEnv: "GEMINI_TTS_RPD",
    defaultRpm: 3,
    defaultRpd: 10,
  },
};

const MINUTE_WINDOW_MS = 60_000;

interface GlobalFeatureState {
  minuteTimestamps: number[];
  dayKey: string;
  dayCount: number;
  cooldownUntil: number;
  cooldownReason: QuotaBlockReason | null;
}

const globalFeatureState = new Map<RateLimitedFeature, GlobalFeatureState>();

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw.trim(), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function getPacificDayKey(now: number): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Los_Angeles",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(now));
}

function getSecondsUntilPacificMidnight(now: number): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(new Date(now));

  const readPart = (type: string) =>
    Number.parseInt(parts.find((p) => p.type === type)?.value ?? "0", 10) || 0;

  const hour = readPart("hour") % 24;
  const minute = readPart("minute");
  const second = readPart("second");
  const elapsedTodaySeconds = hour * 3600 + minute * 60 + second;
  return Math.max(60, 86_400 - elapsedTodaySeconds);
}

export function getFeatureQuotaConfig(feature: RateLimitedFeature) {
  const meta = FEATURE_DEFAULTS[feature];
  return {
    rpm: parsePositiveInt(process.env[meta.rpmEnv], meta.defaultRpm),
    rpd: parsePositiveInt(process.env[meta.rpdEnv], meta.defaultRpd),
  };
}

function getOrCreateGlobalState(
  feature: RateLimitedFeature,
  now: number,
): GlobalFeatureState {
  const today = getPacificDayKey(now);
  let state = globalFeatureState.get(feature);
  if (!state) {
    state = {
      minuteTimestamps: [],
      dayKey: today,
      dayCount: 0,
      cooldownUntil: 0,
      cooldownReason: null,
    };
    globalFeatureState.set(feature, state);
  } else if (state.dayKey !== today) {
    state.dayKey = today;
    state.dayCount = 0;
    if (state.cooldownReason === "rpd") {
      state.cooldownUntil = 0;
      state.cooldownReason = null;
    }
  }
  return state;
}

function retryAfterFromTimestamps(
  timestamps: number[],
  now: number,
): number {
  const oldest = timestamps[0] ?? now;
  return Math.max(1, Math.ceil((oldest + MINUTE_WINDOW_MS - now) / 1000));
}

/**
 * Inspects current availability for a feature without mutating counters.
 */
export function getFeatureAvailability(
  feature: RateLimitedFeature,
  now = Date.now(),
): FeatureAvailability {
  const cfg = getFeatureQuotaConfig(feature);
  const today = getPacificDayKey(now);
  const stored = globalFeatureState.get(feature);

  const activeMinutes = stored
    ? stored.minuteTimestamps.filter((ts) => ts > now - MINUTE_WINDOW_MS)
    : [];
  const activeDayCount =
    stored && stored.dayKey === today ? stored.dayCount : 0;
  const cooldownActive =
    stored &&
    stored.cooldownUntil > now &&
    !(stored.cooldownReason === "rpd" && stored.dayKey !== today);

  if (stored && cooldownActive) {
    return {
      feature,
      available: false,
      remainingMinute: 0,
      remainingDay:
        stored.cooldownReason === "rpd"
          ? 0
          : Math.max(0, cfg.rpd - activeDayCount),
      retryAfterSeconds: Math.max(
        1,
        Math.ceil((stored.cooldownUntil - now) / 1000),
      ),
      reason: stored.cooldownReason ?? "upstream",
    };
  }

  const remainingDay = Math.max(0, cfg.rpd - activeDayCount);
  if (remainingDay <= 0) {
    return {
      feature,
      available: false,
      remainingMinute: 0,
      remainingDay: 0,
      retryAfterSeconds: getSecondsUntilPacificMidnight(now),
      reason: "rpd",
    };
  }

  const remainingMinute = Math.max(0, cfg.rpm - activeMinutes.length);
  if (remainingMinute <= 0) {
    return {
      feature,
      available: false,
      remainingMinute: 0,
      remainingDay,
      retryAfterSeconds: retryAfterFromTimestamps(activeMinutes, now),
      reason: "rpm",
    };
  }

  return {
    feature,
    available: true,
    remainingMinute,
    remainingDay,
    retryAfterSeconds: 0,
    reason: null,
  };
}

export function getAllFeatureAvailability(
  now = Date.now(),
): Record<RateLimitedFeature, FeatureAvailability> {
  return {
    chat: getFeatureAvailability("chat", now),
    transcribe: getFeatureAvailability("transcribe", now),
    tts: getFeatureAvailability("tts", now),
  };
}

/**
 * Atomically checks project-wide RPM + RPD + cooldown limits for a Gemini feature
 * and records usage only when allowed.
 */
export function consumeFeatureQuota(
  feature: RateLimitedFeature,
  units = 1,
  now = Date.now(),
): FeatureQuotaResult {
  const cfg = getFeatureQuotaConfig(feature);
  const gState = getOrCreateGlobalState(feature, now);
  gState.minuteTimestamps = gState.minuteTimestamps.filter(
    (ts) => ts > now - MINUTE_WINDOW_MS,
  );

  if (gState.cooldownUntil > now) {
    return {
      allowed: false,
      feature,
      limit: cfg.rpm,
      remaining: 0,
      dailyRemaining:
        gState.cooldownReason === "rpd"
          ? 0
          : Math.max(0, cfg.rpd - gState.dayCount),
      retryAfterSeconds: Math.max(
        1,
        Math.ceil((gState.cooldownUntil - now) / 1000),
      ),
      reason: gState.cooldownReason ?? "upstream",
      availableAfter: false,
    };
  }

  const dailyRemainingBefore = Math.max(0, cfg.rpd - gState.dayCount);
  if (gState.dayCount + units > cfg.rpd) {
    return {
      allowed: false,
      feature,
      limit: cfg.rpd,
      remaining: 0,
      dailyRemaining: dailyRemainingBefore,
      retryAfterSeconds: getSecondsUntilPacificMidnight(now),
      reason: "rpd",
      availableAfter: false,
    };
  }

  const minuteRemainingBefore = Math.max(
    0,
    cfg.rpm - gState.minuteTimestamps.length,
  );
  if (gState.minuteTimestamps.length + units > cfg.rpm) {
    return {
      allowed: false,
      feature,
      limit: cfg.rpm,
      remaining: minuteRemainingBefore,
      dailyRemaining: dailyRemainingBefore,
      retryAfterSeconds: retryAfterFromTimestamps(gState.minuteTimestamps, now),
      reason: "rpm",
      availableAfter: false,
    };
  }

  for (let i = 0; i < units; i++) {
    gState.minuteTimestamps.push(now);
  }
  gState.dayCount += units;

  const remainingAfterMinute = Math.max(
    0,
    cfg.rpm - gState.minuteTimestamps.length,
  );
  const remainingAfterDay = Math.max(0, cfg.rpd - gState.dayCount);
  const availableAfter = remainingAfterMinute > 0 && remainingAfterDay > 0;

  let nextRetryAfter = 0;
  let nextReason: QuotaBlockReason | null = null;
  if (!availableAfter) {
    if (remainingAfterDay <= 0) {
      nextReason = "rpd";
      nextRetryAfter = getSecondsUntilPacificMidnight(now);
    } else {
      nextReason = "rpm";
      nextRetryAfter = retryAfterFromTimestamps(gState.minuteTimestamps, now);
    }
  }

  return {
    allowed: true,
    feature,
    limit: cfg.rpm,
    remaining: remainingAfterMinute,
    dailyRemaining: remainingAfterDay,
    retryAfterSeconds: nextRetryAfter,
    reason: nextReason,
    availableAfter,
  };
}

/**
 * Marks a feature temporarily unavailable across all users when upstream Gemini returns 429.
 */
export function markFeatureRateLimited(
  feature: RateLimitedFeature,
  options: { isDaily?: boolean; retryAfterSeconds?: number; now?: number } = {},
): number {
  const now = options.now ?? Date.now();
  const gState = getOrCreateGlobalState(feature, now);
  const fallbackSeconds = options.isDaily
    ? getSecondsUntilPacificMidnight(now)
    : 60;
  const retryAfterSeconds = Math.max(
    10,
    options.retryAfterSeconds ?? fallbackSeconds,
  );
  const candidateUntil = now + retryAfterSeconds * 1000;

  if (candidateUntil > gState.cooldownUntil) {
    gState.cooldownUntil = candidateUntil;
    gState.cooldownReason = options.isDaily ? "rpd" : "upstream";
  }

  return Math.max(1, Math.ceil((gState.cooldownUntil - now) / 1000));
}

export function buildFeatureQuotaHeaders(
  quota: Pick<
    FeatureQuotaResult,
    "limit" | "remaining" | "availableAfter" | "retryAfterSeconds" | "reason"
  >,
): Record<string, string> {
  const headers: Record<string, string> = {
    "X-RateLimit-Limit": String(quota.limit),
    "X-RateLimit-Remaining": String(quota.remaining),
    "X-Feature-Available": quota.availableAfter ? "1" : "0",
  };
  if (!quota.availableAfter) {
    if (quota.retryAfterSeconds > 0) {
      headers["Retry-After"] = String(quota.retryAfterSeconds);
    }
    if (quota.reason) {
      headers["X-Quota-Reason"] = quota.reason;
    }
  }
  return headers;
}

/**
 * Clears in-memory quota state (intended for tests).
 */
export function resetRateLimitStore(): void {
  globalFeatureState.clear();
}
