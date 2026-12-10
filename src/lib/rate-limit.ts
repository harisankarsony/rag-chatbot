import { Redis } from "@upstash/redis";
import { getGeminiTtsModels } from "@/lib/gemini";

/**
 * Env-configurable project-wide multi-tier quota limiter.
 * Tracks rolling 60-second RPM windows, Pacific-midnight RPD counters,
 * and upstream cooldowns per provider tier.
 *
 * Uses Upstash Redis (via UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN)
 * when configured so quota state is shared across Vercel serverless containers
 * and survives cold starts; falls back transparently to in-memory tracking.
 */

export type RateLimitedFeature = "chat" | "transcribe" | "tts";
export type QuotaBlockReason = "rpm" | "rpd" | "upstream";

export type ProviderTierId =
  | "gemini-chat"
  | "gemini-transcribe"
  | "gemini-tts-primary"
  | "gemini-tts-fallback";

export interface QuotaTierSummary {
  id: ProviderTierId;
  label: string;
  configured: boolean;
  available: boolean;
  remainingMinute: number;
  remainingDay: number;
  reason: QuotaBlockReason | null;
}

export interface FeatureAvailability {
  feature: RateLimitedFeature;
  available: boolean;
  remainingMinute: number;
  remainingDay: number;
  retryAfterSeconds: number;
  reason: QuotaBlockReason | null;
  activeTierId: ProviderTierId | null;
  activeProviderLabel: string | null;
  usingFallback: boolean;
  tiers: QuotaTierSummary[];
}

export interface TierQuotaResult {
  allowed: boolean;
  tierId: ProviderTierId;
  label: string;
  limit: number;
  remaining: number;
  dailyRemaining: number;
  retryAfterSeconds: number;
  reason: QuotaBlockReason | null;
  availableAfter: boolean;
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

interface TierDefinition {
  id: ProviderTierId;
  feature: RateLimitedFeature;
  rpmEnv: string;
  defaultRpm: number;
  rpdEnv?: string;
  defaultRpd?: number;
  isConfigured: () => boolean;
  getLabel: () => string;
}

const MINUTE_WINDOW_MS = 60_000;

export function hasConfiguredEnvKey(envName: string): boolean {
  const val = process.env[envName]?.trim();
  if (!val) return false;
  return !/^your_.*_here$/i.test(val);
}

function formatGeminiModelLabel(modelId: string, fallback: string): string {
  const trimmed = modelId.trim();
  if (!trimmed) return fallback;
  if (trimmed === "gemini-3.5-transcribe") return "Gemini 3.5 Transcribe";
  if (trimmed === "gemini-3.8-flash-lite-tts") return "Gemini 3.8 Flash-Lite TTS";
  if (trimmed === "gemini-3.8-flash-tts") return "Gemini 3.8 Flash TTS";
  if (trimmed === "gemini-3.1-flash-tts-preview") return "Gemini 3.1 Flash TTS";
  if (trimmed === "gemini-2.5-flash-preview-tts") return "Gemini 2.5 Flash TTS";
  if (trimmed === "gemini-3.5-flash-lite") return "Gemini 3.5 Flash-Lite";
  return trimmed;
}

const TIER_DEFINITIONS: Record<ProviderTierId, TierDefinition> = {
  "gemini-chat": {
    id: "gemini-chat",
    feature: "chat",
    rpmEnv: "GEMINI_CHAT_RPM",
    defaultRpm: 15,
    rpdEnv: "GEMINI_CHAT_RPD",
    defaultRpd: 500,
    isConfigured: () => hasConfiguredEnvKey("GOOGLE_GENERATIVE_AI_API_KEY"),
    getLabel: () =>
      formatGeminiModelLabel(
        process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite",
        "Gemini Chat",
      ),
  },
  "gemini-transcribe": {
    id: "gemini-transcribe",
    feature: "transcribe",
    rpmEnv: "GEMINI_TRANSCRIBE_RPM",
    defaultRpm: 3,
    rpdEnv: "GEMINI_TRANSCRIBE_RPD",
    defaultRpd: 25,
    isConfigured: () => hasConfiguredEnvKey("GOOGLE_GENERATIVE_AI_API_KEY"),
    getLabel: () =>
      formatGeminiModelLabel(
        process.env.GEMINI_TRANSCRIBE_MODEL?.trim() || "gemini-3.5-transcribe",
        "Gemini 3.5 Transcribe",
      ),
  },
  "gemini-tts-primary": {
    id: "gemini-tts-primary",
    feature: "tts",
    rpmEnv: "GEMINI_TTS_RPM",
    defaultRpm: 3,
    rpdEnv: "GEMINI_TTS_RPD",
    defaultRpd: 10,
    isConfigured: () => hasConfiguredEnvKey("GOOGLE_GENERATIVE_AI_API_KEY"),
    getLabel: () =>
      formatGeminiModelLabel(
        getGeminiTtsModels().primary,
        "Gemini 3.8 Flash TTS",
      ),
  },
  "gemini-tts-fallback": {
    id: "gemini-tts-fallback",
    feature: "tts",
    rpmEnv: "GEMINI_TTS_FALLBACK_RPM",
    defaultRpm: 3,
    rpdEnv: "GEMINI_TTS_FALLBACK_RPD",
    defaultRpd: 10,
    isConfigured: () =>
      hasConfiguredEnvKey("GOOGLE_GENERATIVE_AI_API_KEY") &&
      Boolean(getGeminiTtsModels().fallback),
    getLabel: () =>
      formatGeminiModelLabel(
        getGeminiTtsModels().fallback || "gemini-3.8-flash-lite-tts",
        "Gemini 3.8 Flash-Lite TTS",
      ),
  },
};

const FEATURE_TIER_ORDER: Record<RateLimitedFeature, ProviderTierId[]> = {
  chat: ["gemini-chat"],
  transcribe: ["gemini-transcribe"],
  tts: ["gemini-tts-primary", "gemini-tts-fallback"],
};

interface GlobalTierState {
  minuteTimestamps: number[];
  dayKey: string;
  dayCount: number;
  cooldownUntil: number;
  cooldownReason: QuotaBlockReason | null;
}

const globalTierState = new Map<ProviderTierId, GlobalTierState>();

export interface RateLimitRedisClient {
  get<TData = unknown>(key: string): Promise<TData | null>;
  mget<TData extends unknown[] = unknown[]>(...keys: string[]): Promise<TData>;
  set(
    key: string,
    value: unknown,
    opts?: { ex?: number },
  ): Promise<unknown>;
}

const REDIS_KEY_PREFIX = "netra:quota:v1:";
let cachedRedisClient: {
  url: string;
  token: string;
  client: RateLimitRedisClient;
} | null = null;
let testRedisOverride: RateLimitRedisClient | null | undefined;

function getActiveRedisClient(): RateLimitRedisClient | null {
  if (testRedisOverride !== undefined) {
    return testRedisOverride;
  }
  if (
    !hasConfiguredEnvKey("UPSTASH_REDIS_REST_URL") ||
    !hasConfiguredEnvKey("UPSTASH_REDIS_REST_TOKEN")
  ) {
    return null;
  }
  const url = process.env.UPSTASH_REDIS_REST_URL!.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN!.trim();
  if (
    cachedRedisClient &&
    cachedRedisClient.url === url &&
    cachedRedisClient.token === token
  ) {
    return cachedRedisClient.client;
  }
  const client = new Redis({ url, token }) as unknown as RateLimitRedisClient;
  cachedRedisClient = { url, token, client };
  return client;
}

function getRedisTierKey(tierId: ProviderTierId): string {
  return `${REDIS_KEY_PREFIX}${tierId}`;
}

function createEmptyTierState(dayKey: string): GlobalTierState {
  return {
    minuteTimestamps: [],
    dayKey,
    dayCount: 0,
    cooldownUntil: 0,
    cooldownReason: null,
  };
}

function normalizeTierState(
  raw: GlobalTierState | null | undefined,
  now: number,
): GlobalTierState {
  const { dayKey } = getPacificDateParts(now);
  if (!raw || typeof raw !== "object") {
    return createEmptyTierState(dayKey);
  }

  const state: GlobalTierState = {
    minuteTimestamps: Array.isArray(raw.minuteTimestamps)
      ? raw.minuteTimestamps.filter(
          (ts) => typeof ts === "number" && ts > now - MINUTE_WINDOW_MS,
        )
      : [],
    dayKey: typeof raw.dayKey === "string" ? raw.dayKey : dayKey,
    dayCount: typeof raw.dayCount === "number" ? raw.dayCount : 0,
    cooldownUntil: typeof raw.cooldownUntil === "number" ? raw.cooldownUntil : 0,
    cooldownReason: raw.cooldownReason ?? null,
  };

  if (state.dayKey !== dayKey) {
    state.dayKey = dayKey;
    state.dayCount = 0;
    if (state.cooldownReason === "rpd") {
      state.cooldownUntil = 0;
      state.cooldownReason = null;
    }
  }

  return state;
}

function computeTierTtlSeconds(state: GlobalTierState, now: number): number {
  let ttl = 120;
  if (state.dayCount > 0) {
    ttl = Math.max(ttl, getSecondsUntilPacificMidnight(now) + 3600);
  }
  if (state.cooldownUntil > now) {
    ttl = Math.max(ttl, Math.ceil((state.cooldownUntil - now) / 1000) + 60);
  }
  return ttl;
}

async function readTierStates(
  tierIds: ProviderTierId[],
  now: number,
): Promise<Map<ProviderTierId, GlobalTierState>> {
  const result = new Map<ProviderTierId, GlobalTierState>();
  if (tierIds.length === 0) return result;

  const redis = getActiveRedisClient();
  if (redis) {
    try {
      const keys = tierIds.map(getRedisTierKey);
      const values = await redis.mget<(GlobalTierState | null)[]>(...keys);
      tierIds.forEach((tierId, idx) => {
        const normalized = normalizeTierState(values?.[idx], now);
        globalTierState.set(tierId, normalized);
        result.set(tierId, normalized);
      });
      return result;
    } catch (err) {
      console.warn(
        "Redis mget failed; falling back to in-memory quota state:",
        err,
      );
    }
  }

  for (const tierId of tierIds) {
    result.set(tierId, getOrCreateTierState(tierId, now));
  }
  return result;
}

async function readTierState(
  tierId: ProviderTierId,
  now: number,
): Promise<GlobalTierState> {
  const redis = getActiveRedisClient();
  if (redis) {
    try {
      const raw = await redis.get<GlobalTierState>(getRedisTierKey(tierId));
      const normalized = normalizeTierState(raw, now);
      globalTierState.set(tierId, normalized);
      return normalized;
    } catch (err) {
      console.warn(
        `Redis get failed for "${tierId}"; falling back to in-memory quota state:`,
        err,
      );
    }
  }
  return getOrCreateTierState(tierId, now);
}

async function writeTierState(
  tierId: ProviderTierId,
  state: GlobalTierState,
  now: number,
): Promise<void> {
  globalTierState.set(tierId, state);
  const redis = getActiveRedisClient();
  if (redis) {
    try {
      await redis.set(getRedisTierKey(tierId), state, {
        ex: computeTierTtlSeconds(state, now),
      });
    } catch (err) {
      console.warn(
        `Redis set failed for "${tierId}"; state kept in memory only:`,
        err,
      );
    }
  }
}

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw.trim(), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function getPacificDateParts(now: number): {
  hour: number;
  minute: number;
  second: number;
  dayKey: string;
} {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(new Date(now));

  const readStr = (type: string) =>
    parts.find((p) => p.type === type)?.value ?? "00";

  return {
    hour: (Number.parseInt(readStr("hour"), 10) || 0) % 24,
    minute: Number.parseInt(readStr("minute"), 10) || 0,
    second: Number.parseInt(readStr("second"), 10) || 0,
    dayKey: `${readStr("year")}-${readStr("month")}-${readStr("day")}`,
  };
}

function getSecondsUntilPacificMidnight(now: number): number {
  const { hour, minute, second } = getPacificDateParts(now);
  const elapsedTodaySeconds = hour * 3600 + minute * 60 + second;
  return Math.max(60, 86_400 - elapsedTodaySeconds);
}

export function getTierQuotaConfig(tierId: ProviderTierId) {
  const def = TIER_DEFINITIONS[tierId];
  return {
    rpm: parsePositiveInt(process.env[def.rpmEnv], def.defaultRpm),
    rpd:
      def.rpdEnv && def.defaultRpd !== undefined
        ? parsePositiveInt(process.env[def.rpdEnv], def.defaultRpd)
        : null,
  };
}

export function getFeatureQuotaConfig(feature: RateLimitedFeature) {
  const primaryTier = FEATURE_TIER_ORDER[feature][0];
  const cfg = getTierQuotaConfig(primaryTier);
  return {
    rpm: cfg.rpm,
    rpd: cfg.rpd ?? 0,
  };
}

function getOrCreateTierState(
  tierId: ProviderTierId,
  now: number,
): GlobalTierState {
  const { dayKey } = getPacificDateParts(now);
  let state = globalTierState.get(tierId);
  if (!state) {
    state = {
      minuteTimestamps: [],
      dayKey,
      dayCount: 0,
      cooldownUntil: 0,
      cooldownReason: null,
    };
    globalTierState.set(tierId, state);
    return state;
  }

  if (state.dayKey !== dayKey) {
    state.dayKey = dayKey;
    state.dayCount = 0;
    if (state.cooldownReason === "rpd") {
      state.cooldownUntil = 0;
      state.cooldownReason = null;
    }
  }

  return state;
}

function retryAfterFromTimestamps(timestamps: number[], now: number): number {
  const oldest = timestamps[0] ?? now;
  return Math.max(1, Math.ceil((oldest + MINUTE_WINDOW_MS - now) / 1000));
}

export function getConfiguredFeatureTiers(
  feature: RateLimitedFeature,
): ProviderTierId[] {
  return FEATURE_TIER_ORDER[feature].filter((id) =>
    TIER_DEFINITIONS[id].isConfigured(),
  );
}

export function hasAnyConfiguredTier(feature: RateLimitedFeature): boolean {
  return getConfiguredFeatureTiers(feature).length > 0;
}

function inspectTierAvailability(
  tierId: ProviderTierId,
  now: number,
  storedState?: GlobalTierState,
): QuotaTierSummary & { retryAfterSeconds: number } {
  const def = TIER_DEFINITIONS[tierId];
  const cfg = getTierQuotaConfig(tierId);
  const configured = def.isConfigured();
  const label = def.getLabel();
  const { dayKey } = getPacificDateParts(now);
  const stored = storedState ?? globalTierState.get(tierId);

  const activeMinutes = stored
    ? stored.minuteTimestamps.filter((ts) => ts > now - MINUTE_WINDOW_MS)
    : [];
  const activeDayCount =
    stored && stored.dayKey === dayKey ? stored.dayCount : 0;

  const remainingDay =
    cfg.rpd !== null ? Math.max(0, cfg.rpd - activeDayCount) : -1;

  if (!configured) {
    return {
      id: tierId,
      label,
      configured: false,
      available: false,
      remainingMinute: 0,
      remainingDay: 0,
      retryAfterSeconds: 0,
      reason: null,
    };
  }

  const cooldownActive =
    stored &&
    stored.cooldownUntil > now &&
    !(stored.cooldownReason === "rpd" && stored.dayKey !== dayKey);

  if (stored && cooldownActive) {
    return {
      id: tierId,
      label,
      configured: true,
      available: false,
      remainingMinute: 0,
      remainingDay: stored.cooldownReason === "rpd" ? 0 : remainingDay,
      retryAfterSeconds: Math.max(
        1,
        Math.ceil((stored.cooldownUntil - now) / 1000),
      ),
      reason: stored.cooldownReason ?? "upstream",
    };
  }

  if (cfg.rpd !== null && remainingDay <= 0) {
    return {
      id: tierId,
      label,
      configured: true,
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
      id: tierId,
      label,
      configured: true,
      available: false,
      remainingMinute: 0,
      remainingDay,
      retryAfterSeconds: retryAfterFromTimestamps(activeMinutes, now),
      reason: "rpm",
    };
  }

  return {
    id: tierId,
    label,
    configured: true,
    available: true,
    remainingMinute,
    remainingDay,
    retryAfterSeconds: 0,
    reason: null,
  };
}

/**
 * Inspects current availability for a feature across its ordered provider tiers
 * without mutating counters.
 */
function buildFeatureAvailabilityFromStates(
  feature: RateLimitedFeature,
  configuredIds: ProviderTierId[],
  states: Map<ProviderTierId, GlobalTierState>,
  now: number,
): FeatureAvailability {
  const inspectedConfigured = configuredIds.map((id) =>
    inspectTierAvailability(id, now, states.get(id)),
  );

  const tierSummaries: QuotaTierSummary[] = inspectedConfigured.map((item) => ({
    id: item.id,
    label: item.label,
    configured: item.configured,
    available: item.available,
    remainingMinute: item.remainingMinute,
    remainingDay: item.remainingDay,
    reason: item.reason,
  }));

  if (inspectedConfigured.length === 0) {
    return {
      feature,
      available: false,
      remainingMinute: 0,
      remainingDay: 0,
      retryAfterSeconds: 60,
      reason: "upstream",
      activeTierId: null,
      activeProviderLabel: null,
      usingFallback: false,
      tiers: [],
    };
  }

  const activeIndex = inspectedConfigured.findIndex((item) => item.available);
  if (activeIndex !== -1) {
    const active = inspectedConfigured[activeIndex];
    return {
      feature,
      available: true,
      remainingMinute: active.remainingMinute,
      remainingDay: active.remainingDay,
      retryAfterSeconds: 0,
      reason: null,
      activeTierId: active.id,
      activeProviderLabel: active.label,
      usingFallback: activeIndex > 0,
      tiers: tierSummaries,
    };
  }

  const soonest = inspectedConfigured.reduce((best, current) =>
    current.retryAfterSeconds < best.retryAfterSeconds ? current : best,
  );

  return {
    feature,
    available: false,
    remainingMinute: 0,
    remainingDay: 0,
    retryAfterSeconds: Math.max(1, soonest.retryAfterSeconds),
    reason: soonest.reason ?? "upstream",
    activeTierId: null,
    activeProviderLabel: inspectedConfigured[0]?.label ?? null,
    usingFallback: false,
    tiers: tierSummaries,
  };
}

/**
 * Reads combined availability across all configured provider tiers for a single feature.
 */
export async function getFeatureAvailability(
  feature: RateLimitedFeature,
  now = Date.now(),
): Promise<FeatureAvailability> {
  const configuredIds = getConfiguredFeatureTiers(feature);
  const states = await readTierStates(configuredIds, now);
  return buildFeatureAvailabilityFromStates(feature, configuredIds, states, now);
}

/**
 * Fetches availability for chat, voice input, and TTS in a single batched state read.
 */
export async function getAllFeatureAvailability(
  now = Date.now(),
): Promise<Record<RateLimitedFeature, FeatureAvailability>> {
  const chatIds = getConfiguredFeatureTiers("chat");
  const transcribeIds = getConfiguredFeatureTiers("transcribe");
  const ttsIds = getConfiguredFeatureTiers("tts");
  const allIds = Array.from(
    new Set<ProviderTierId>([...chatIds, ...transcribeIds, ...ttsIds]),
  );
  const states = await readTierStates(allIds, now);

  return {
    chat: buildFeatureAvailabilityFromStates("chat", chatIds, states, now),
    transcribe: buildFeatureAvailabilityFromStates(
      "transcribe",
      transcribeIds,
      states,
      now,
    ),
    tts: buildFeatureAvailabilityFromStates("tts", ttsIds, states, now),
  };
}

/**
 * Atomically checks and consumes quota for a single provider tier.
 */
export async function consumeTierQuota(
  tierId: ProviderTierId,
  requestUnits = 1,
  now = Date.now(),
): Promise<TierQuotaResult> {
  const def = TIER_DEFINITIONS[tierId];
  const cfg = getTierQuotaConfig(tierId);
  const label = def.getLabel();

  if (!def.isConfigured()) {
    return {
      allowed: false,
      tierId,
      label,
      limit: cfg.rpm,
      remaining: 0,
      dailyRemaining: 0,
      retryAfterSeconds: 60,
      reason: "upstream",
      availableAfter: false,
    };
  }

  const state = await readTierState(tierId, now);
  state.minuteTimestamps = state.minuteTimestamps.filter(
    (ts) => ts > now - MINUTE_WINDOW_MS,
  );

  const dailyRemainingBefore =
    cfg.rpd !== null ? Math.max(0, cfg.rpd - state.dayCount) : -1;

  if (state.cooldownUntil > now) {
    return {
      allowed: false,
      tierId,
      label,
      limit: cfg.rpm,
      remaining: 0,
      dailyRemaining: state.cooldownReason === "rpd" ? 0 : dailyRemainingBefore,
      retryAfterSeconds: Math.max(
        1,
        Math.ceil((state.cooldownUntil - now) / 1000),
      ),
      reason: state.cooldownReason ?? "upstream",
      availableAfter: false,
    };
  }

  if (cfg.rpd !== null && state.dayCount + requestUnits > cfg.rpd) {
    return {
      allowed: false,
      tierId,
      label,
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
    cfg.rpm - state.minuteTimestamps.length,
  );
  if (state.minuteTimestamps.length + requestUnits > cfg.rpm) {
    return {
      allowed: false,
      tierId,
      label,
      limit: cfg.rpm,
      remaining: minuteRemainingBefore,
      dailyRemaining: dailyRemainingBefore,
      retryAfterSeconds: retryAfterFromTimestamps(state.minuteTimestamps, now),
      reason: "rpm",
      availableAfter: false,
    };
  }

  for (let i = 0; i < requestUnits; i++) {
    state.minuteTimestamps.push(now);
  }
  state.dayCount += requestUnits;
  await writeTierState(tierId, state, now);

  const remainingAfterMinute = Math.max(
    0,
    cfg.rpm - state.minuteTimestamps.length,
  );
  const remainingAfterDay =
    cfg.rpd !== null ? Math.max(0, cfg.rpd - state.dayCount) : -1;

  const hasDailyBudget = cfg.rpd === null || remainingAfterDay > 0;
  const availableAfter = remainingAfterMinute > 0 && hasDailyBudget;

  let nextRetryAfter = 0;
  let nextReason: QuotaBlockReason | null = null;
  if (!availableAfter) {
    if (!hasDailyBudget) {
      nextReason = "rpd";
      nextRetryAfter = getSecondsUntilPacificMidnight(now);
    } else {
      nextReason = "rpm";
      nextRetryAfter = retryAfterFromTimestamps(state.minuteTimestamps, now);
    }
  }

  return {
    allowed: true,
    tierId,
    label,
    limit: cfg.rpm,
    remaining: remainingAfterMinute,
    dailyRemaining: remainingAfterDay,
    retryAfterSeconds: nextRetryAfter,
    reason: nextReason,
    availableAfter,
  };
}

/**
 * Marks a single provider tier temporarily unavailable across all users when upstream returns 429 or 5xx.
 */
export async function markTierRateLimited(
  tierId: ProviderTierId,
  options: {
    isDaily?: boolean;
    retryAfterSeconds?: number;
    now?: number;
  } = {},
): Promise<number> {
  const now = options.now ?? Date.now();
  const state = await readTierState(tierId, now);
  const fallbackSeconds = options.isDaily
    ? getSecondsUntilPacificMidnight(now)
    : 60;

  const retryAfterSeconds = Math.max(
    10,
    options.retryAfterSeconds ?? fallbackSeconds,
  );
  const candidateUntil = now + retryAfterSeconds * 1000;

  if (candidateUntil > state.cooldownUntil) {
    state.cooldownUntil = candidateUntil;
    state.cooldownReason = options.isDaily ? "rpd" : "upstream";
    await writeTierState(tierId, state, now);
  }

  return Math.max(1, Math.ceil((state.cooldownUntil - now) / 1000));
}

/**
 * Consumes quota on a feature's primary tier and reports resulting availability across all tiers.
 */
export async function consumeFeatureQuota(
  feature: RateLimitedFeature,
  units = 1,
  now = Date.now(),
): Promise<FeatureQuotaResult> {
  const configuredTiers = FEATURE_TIER_ORDER[feature];
  const primaryTier = configuredTiers[0];
  const tierRes = await consumeTierQuota(primaryTier, units, now);

  if (configuredTiers.length === 1) {
    return {
      allowed: tierRes.allowed,
      feature,
      limit: tierRes.limit,
      remaining: tierRes.remaining,
      dailyRemaining: tierRes.dailyRemaining,
      retryAfterSeconds: tierRes.availableAfter ? 0 : tierRes.retryAfterSeconds,
      reason: tierRes.availableAfter ? null : tierRes.reason,
      availableAfter: tierRes.availableAfter,
    };
  }

  const overallAvailability = await getFeatureAvailability(feature, now);

  return {
    allowed: tierRes.allowed,
    feature,
    limit: tierRes.limit,
    remaining: tierRes.remaining,
    dailyRemaining: tierRes.dailyRemaining,
    retryAfterSeconds: overallAvailability.available
      ? 0
      : overallAvailability.retryAfterSeconds,
    reason: overallAvailability.available
      ? null
      : (overallAvailability.reason ?? tierRes.reason),
    availableAfter: overallAvailability.available,
  };
}

/**
 * Marks the primary tier of a feature rate-limited across all users.
 */
export async function markFeatureRateLimited(
  feature: RateLimitedFeature,
  options: { isDaily?: boolean; retryAfterSeconds?: number; now?: number } = {},
): Promise<number> {
  const primaryTier = FEATURE_TIER_ORDER[feature][0];
  return markTierRateLimited(primaryTier, options);
}

/**
 * Serializes live quota, active provider tier, and retry timing into standard HTTP headers
 * so the client updates UI availability without waiting for a separate `/api/limits` poll.
 */
export function buildFeatureQuotaHeaders(
  input:
    | FeatureAvailability
    | Pick<
        FeatureQuotaResult,
        "limit" | "remaining" | "availableAfter" | "retryAfterSeconds" | "reason"
      >,
): Record<string, string> {
  if ("tiers" in input) {
    const activeTierLimit =
      input.activeTierId !== null
        ? getTierQuotaConfig(input.activeTierId).rpm
        : getFeatureQuotaConfig(input.feature).rpm;

    const headers: Record<string, string> = {
      "X-RateLimit-Limit": String(activeTierLimit),
      "X-RateLimit-Remaining": String(input.remainingMinute),
      "X-Feature-Available": input.available ? "1" : "0",
      "X-Quota-Using-Fallback": input.usingFallback ? "1" : "0",
    };

    if (input.activeTierId) {
      headers["X-Quota-Tier"] = input.activeTierId;
    }
    if (input.activeProviderLabel) {
      headers["X-Quota-Provider"] = input.activeProviderLabel;
    }
    if (input.remainingDay >= 0) {
      headers["X-Quota-Remaining-Day"] = String(input.remainingDay);
    }
    if (!input.available) {
      if (input.retryAfterSeconds > 0) {
        headers["Retry-After"] = String(input.retryAfterSeconds);
      }
      if (input.reason) {
        headers["X-Quota-Reason"] = input.reason;
      }
    }
    return headers;
  }

  const headers: Record<string, string> = {
    "X-RateLimit-Limit": String(input.limit),
    "X-RateLimit-Remaining": String(input.remaining),
    "X-Feature-Available": input.availableAfter ? "1" : "0",
  };
  if (!input.availableAfter) {
    if (input.retryAfterSeconds > 0) {
      headers["Retry-After"] = String(input.retryAfterSeconds);
    }
    if (input.reason) {
      headers["X-Quota-Reason"] = input.reason;
    }
  }
  return headers;
}

/**
 * Clears in-memory quota state (intended for tests).
 */
export function resetRateLimitStore(): void {
  globalTierState.clear();
}

/**
 * Overrides the Redis client (intended for unit/route tests).
 * Pass `undefined` to restore automatic env-based client selection.
 */
export function setRateLimitRedisForTesting(
  client: RateLimitRedisClient | null | undefined,
): void {
  testRedisOverride = client;
}
