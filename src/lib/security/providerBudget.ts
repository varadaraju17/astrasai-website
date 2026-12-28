import * as Sentry from '@sentry/nextjs';
import {
  checkRateLimit,
  getRateLimitCount,
  getUtcDayBucket,
  secondsUntilUtcMidnight,
} from '@/lib/security/rateLimit';

export type AiProviderId = 'gemini' | 'groq' | 'openrouter' | 'cloudflare';

const ALL_PROVIDERS: AiProviderId[] = ['gemini', 'groq', 'openrouter', 'cloudflare'];

const PROVIDER_ENV_KEYS: Record<AiProviderId, string> = {
  gemini: 'GEMINI_PROVIDER_DAILY_LIMIT',
  groq: 'GROQ_PROVIDER_DAILY_LIMIT',
  openrouter: 'OPENROUTER_PROVIDER_DAILY_LIMIT',
  cloudflare: 'CLOUDFLARE_PROVIDER_DAILY_LIMIT',
};

// Conservative Dec-2026 free-tier defaults (override via env only for verified quotas).
// Groq's free plan allows 100 RPD per model across 3 free text models (~300 RPD aggregate).
const DEFAULT_PROVIDER_LIMITS: Record<AiProviderId, number> = {
  gemini: 500,
  groq: 300,
  openrouter: 50,
  cloudflare: 100,
};

const DEFAULT_GEMINI_EMBED_DAILY_LIMIT = 1_500;
const GEMINI_EMBED_MODEL_ID = 'gemini-embedding-001';

export interface ModelFreeQuota {
  rpd: number;
  tpd: number;
  tpm?: number;
  rpm?: number;
  freeTier: true;
  trainsOnData?: boolean;
}

export const MODEL_FREE_TIER_LIMITS: Readonly<Record<string, ModelFreeQuota>> = {
  'groq:openai/gpt-oss-120b': {
    rpd: 100,
    tpd: 200_000,
    tpm: 8_000,
    rpm: 10,
    freeTier: true,
    trainsOnData: false,
  },
  'groq:openai/gpt-oss-20b': {
    rpd: 100,
    tpd: 200_000,
    tpm: 8_000,
    rpm: 10,
    freeTier: true,
    trainsOnData: false,
  },
  'groq:qwen/qwen3.8-27b': {
    rpd: 100,
    tpd: 200_000,
    tpm: 8_000,
    rpm: 10,
    freeTier: true,
    trainsOnData: false,
  },
  'gemini:gemini-3.1-flash-lite': {
    rpd: 500,
    tpd: 1_000_000,
    freeTier: true,
    trainsOnData: true,
  },
  'gemini:gemini-3.5-flash-lite': {
    rpd: 500,
    tpd: 1_000_000,
    freeTier: true,
    trainsOnData: true,
  },
  'openrouter:openrouter/free': {
    rpd: 50,
    tpd: 200_000,
    rpm: 20,
    freeTier: true,
    trainsOnData: true,
  },
  'cloudflare:@cf/meta/llama-3.1-8b-instruct': {
    rpd: 120,
    tpd: 300_000,
    freeTier: true,
    trainsOnData: false,
  },
  'cloudflare:@cf/openai/gpt-oss-20b': {
    rpd: 100,
    tpd: 250_000,
    freeTier: true,
    trainsOnData: false,
  },
  // Approved free-tier non-chat models (embeddings, STT, image generation)
  'gemini:gemini-embedding-001': {
    rpd: 1_500,
    tpd: 1_000_000,
    freeTier: true,
    trainsOnData: true,
  },
  'groq:whisper-large-v3-turbo': {
    rpd: 2_000,
    tpd: 2_000_000,
    rpm: 20,
    freeTier: true,
    trainsOnData: false,
  },
  'cloudflare:@cf/black-forest-labs/flux-2-klein-9b': {
    rpd: 100,
    tpd: 100_000,
    freeTier: true,
    trainsOnData: false,
  },
  'cloudflare:@cf/black-forest-labs/flux-2-klein-4b': {
    rpd: 100,
    tpd: 100_000,
    freeTier: true,
    trainsOnData: false,
  },
  'cloudflare:@cf/black-forest-labs/flux-1-schnell': {
    rpd: 100,
    tpd: 100_000,
    freeTier: true,
    trainsOnData: false,
  },
  'cloudflare:@cf/leonardo/lucid-origin': {
    rpd: 100,
    tpd: 100_000,
    freeTier: true,
    trainsOnData: false,
  },
  'cloudflare:@cf/leonardo/phoenix-1.0': {
    rpd: 100,
    tpd: 100_000,
    freeTier: true,
    trainsOnData: false,
  },
};

export const SOFT_LIMIT_PCT = 80;
export const HARD_LIMIT_PCT = 92;

const MAX_LOCAL_ENTRIES = 200;
const localCooldowns = new Map<string, number>();
const localTokenCounters = new Map<string, { tokens: number; resetAt: number }>();
const lastAlertAt = new Map<string, number>();

export interface ReserveProviderResult {
  ok: boolean;
  retryAfter: number;
  retryAfterIso?: string;
  nearLimit?: boolean;
  underMaintenance?: boolean;
  reason?:
    | 'budget'
    | 'token_budget'
    | 'paid_blocked'
    | 'confidential_blocked'
    | 'maintenance'
    | 'unavailable';
}

export interface ProviderBudgetStatus {
  provider: AiProviderId;
  used: number;
  limit: number;
  pct: number;
  softLimited?: boolean;
  autoMaintenance?: boolean;
  killSwitched?: boolean;
  retryAfterIso?: string;
  tokensUsed?: number;
  storageMode?: 'redis' | 'redis-degraded' | 'local-fallback';
}

export type CostStatus = 'policy_free_only' | 'estimated' | 'unknown';

const RESERVE_TPM_LUA = `
local key = KEYS[1]
local est = tonumber(ARGV[1])
local max_tpm = tonumber(ARGV[2])
local ttl = tonumber(ARGV[3])
local current = tonumber(redis.call('GET', key) or '0')
if current + est > max_tpm then
  local rem = redis.call('TTL', key)
  if rem < 1 then rem = ttl end
  return {0, current, rem}
end
local updated = redis.call('INCRBY', key, est)
if redis.call('TTL', key) < 0 then
  redis.call('EXPIRE', key, ttl)
end
return {1, updated, ttl}
`;

let lastRedisFailureMs = 0;
let lastRedisSuccessMs = 0;

function markRedisOk(): void {
  lastRedisSuccessMs = Date.now();
}

function markRedisFail(): void {
  lastRedisFailureMs = Date.now();
}

export function isGlobalAiKillSwitchActive(): boolean {
  return process.env.AI_GLOBAL_KILL_SWITCH?.trim().toLowerCase() === 'true';
}

export function isProviderDisabledByKillSwitch(provider: AiProviderId): boolean {
  if (isGlobalAiKillSwitchActive()) return true;
  const raw = process.env.AI_DISABLED_PROVIDERS?.trim().toLowerCase() || '';
  if (!raw) return false;
  return raw
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean)
    .includes(provider);
}

export function resolveCostStatus(): CostStatus {
  // Never assert 'confirmed_free' purely from ALLOW_PAID_INFERENCE=false; billing APIs are not verified at runtime.
  return isFreeOnlyMode() ? 'policy_free_only' : 'unknown';
}

function isProductionLike(): boolean {
  return (
    process.env.NODE_ENV === 'production' ||
    process.env.VERCEL_ENV === 'production' ||
    process.env.VERCEL_ENV === 'preview'
  );
}

export function isDistributedBudgetConfigured(): boolean {
  return getValidatedRedisConfig() !== null;
}

function getValidatedRedisConfig(): { url: string; token: string } | null {
  const rawUrl = process.env.UPSTASH_REDIS_REST_URL?.trim().replace(/\/+$/, '') || '';
  const rawToken = process.env.UPSTASH_REDIS_REST_TOKEN?.trim() || '';
  if (!rawUrl || !rawToken) return null;
  if (rawUrl.toLowerCase().startsWith('your_') || rawToken.toLowerCase().startsWith('your_')) {
    return null;
  }
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
  } catch {
    return null;
  }
  return { url: rawUrl, token: rawToken };
}

function getKeyPrefix(): string {
  const custom = process.env.REDIS_KEY_PREFIX?.trim();
  if (custom) return `${custom.endsWith(':') ? custom : `${custom}:`}rl:`;
  return process.env.VERCEL_ENV === 'preview' ? 'staging:rl:' : 'rl:';
}

function readPctEnv(envName: string, fallback: number): number {
  const raw = process.env[envName]?.trim();
  const parsed = raw ? Number(raw) : NaN;
  if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 100) return Math.round(parsed);
  return fallback;
}

function getThresholds(): { softPct: number; hardPct: number } {
  const hardPct = readPctEnv('PROVIDER_HARD_LIMIT_PCT', HARD_LIMIT_PCT);
  const softPct = Math.min(hardPct, readPctEnv('PROVIDER_SOFT_LIMIT_PCT', SOFT_LIMIT_PCT));
  return { softPct, hardPct };
}

function nextUtcMidnightIso(now = new Date()): string {
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1)
  ).toISOString();
}

function formatUtcResetClock(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return '00:00 UTC';
  const hh = String(parsed.getUTCHours()).padStart(2, '0');
  const mm = String(parsed.getUTCMinutes()).padStart(2, '0');
  return `${hh}:${mm} UTC`;
}

function emitThrottledWarning(alertKey: string, message: string): void {
  const now = Date.now();
  const last = lastAlertAt.get(alertKey) ?? 0;
  if (now - last < 300_000) return;
  if (lastAlertAt.size >= MAX_LOCAL_ENTRIES) {
    const oldest = lastAlertAt.keys().next().value;
    if (oldest !== undefined) lastAlertAt.delete(oldest);
  }
  lastAlertAt.set(alertKey, now);
  Sentry.captureMessage(message, 'warning');
}

function sanitizeModelKey(model: string): string {
  return (
    model
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9._:-]/g, '_')
      .slice(0, 80) || 'default'
  );
}

function capMap<T>(map: Map<string, T>): void {
  while (map.size >= MAX_LOCAL_ENTRIES) {
    const oldest = map.keys().next().value;
    if (oldest === undefined) break;
    map.delete(oldest);
  }
}

export function getProviderDailyLimit(provider: AiProviderId): number {
  const raw = process.env[PROVIDER_ENV_KEYS[provider]]?.trim();
  const parsed = raw ? Number(raw) : NaN;
  if (Number.isSafeInteger(parsed) && parsed > 0) return parsed;
  return DEFAULT_PROVIDER_LIMITS[provider];
}

function getGeminiEmbedDailyLimit(): number {
  const raw = process.env.GEMINI_EMBED_DAILY_LIMIT?.trim();
  const parsed = raw ? Number(raw) : NaN;
  if (Number.isSafeInteger(parsed) && parsed > 0) return parsed;
  return DEFAULT_GEMINI_EMBED_DAILY_LIMIT;
}

export function formatMaintenanceResponse(
  retryAfter: number,
  retryAfterIso?: string,
  customMessage?: string
): { error: string; underMaintenance: true; retryAfter: number; retryAfterIso: string } {
  const safeRetry = Math.max(1, Math.ceil(retryAfter));
  const iso = retryAfterIso || nextUtcMidnightIso();
  const message =
    customMessage?.trim() ||
    `AI capacity is temporarily under maintenance while resources refresh. Please try again after ${formatUtcResetClock(iso)}.`;
  return {
    error: message,
    underMaintenance: true,
    retryAfter: safeRetry,
    retryAfterIso: iso,
  };
}

function getUtcMinuteBucket(now = new Date()): { bucket: string; secondsLeft: number } {
  const epochMin = Math.floor(now.getTime() / 60_000);
  const secondsLeft = Math.max(1, 60 - now.getUTCSeconds());
  return { bucket: String(epochMin), secondsLeft };
}

/**
 * Reserves slot(s) against the provider-wide UTC daily budget (including retries,
 * fallbacks, and routing calls) enforcing soft/hard maintenance thresholds and,
 * when `options.model` is provided, strict free-only model allowlist checks.
 */
export async function reserveProviderCall(
  provider: AiProviderId,
  signal?: AbortSignal,
  units = 1,
  options?: { model?: string; isConfidential?: boolean }
): Promise<ReserveProviderResult> {
  const now = new Date();
  const day = getUtcDayBucket(now);
  const window = secondsUntilUtcMidnight(now, now.getTime());
  const retryAfterIso = nextUtcMidnightIso(now);

  if (isProviderDisabledByKillSwitch(provider)) {
    return {
      ok: false,
      retryAfter: 300,
      retryAfterIso,
      underMaintenance: true,
      reason: 'maintenance',
    };
  }

  if (options?.model) {
    const policy = isApprovedFreeModel(provider, options.model, {
      isConfidential: options.isConfidential,
    });
    if (!policy.allowed) {
      return {
        ok: false,
        retryAfter: window,
        retryAfterIso,
        underMaintenance: false,
        reason: policy.reason ?? 'paid_blocked',
      };
    }
  }

  const isGeminiEmbed = provider === 'gemini' && options?.model === GEMINI_EMBED_MODEL_ID;
  const budgetKey = isGeminiEmbed ? `embed-day:${day}` : `provider:${provider}:${day}`;
  const limit = isGeminiEmbed ? getGeminiEmbedDailyLimit() : getProviderDailyLimit(provider);
  const { softPct, hardPct } = getThresholds();
  const hardLimit = Math.max(1, Math.floor((limit * hardPct) / 100));
  const softLimit = Math.max(1, Math.floor((limit * softPct) / 100));

  const res = await checkRateLimit(budgetKey, 'global', hardLimit, window, signal, {
    failClosed: true,
    units,
  });

  if (!res.ok) {
    const unavailable = Boolean(res.unavailable);
    emitThrottledWarning(
      `${provider}:${isGeminiEmbed ? 'embed:' : ''}${unavailable ? 'unavailable' : 'hard'}:${day}`,
      unavailable
        ? `AI capacity check unavailable for slot ${provider}.`
        : `AI provider daily hard threshold (${hardPct}%) reached for ${provider}.`
    );
    return {
      ok: false,
      retryAfter: Math.max(1, res.retryAfter),
      retryAfterIso,
      nearLimit: !unavailable,
      underMaintenance: true,
      reason: unavailable ? 'unavailable' : 'budget',
    };
  }

  let nearLimit = false;
  try {
    const used = await getRateLimitCount(budgetKey, 'global');
    if (used >= softLimit) {
      nearLimit = true;
      emitThrottledWarning(
        `${provider}:${isGeminiEmbed ? 'embed:' : ''}soft:${day}`,
        `AI provider daily soft threshold (${softPct}%) crossed for ${provider}.`
      );
    }
  } catch {
    // Best-effort soft-threshold inspection never fails an admitted reservation.
  }

  return { ok: true, retryAfter: 0, nearLimit };
}

function incrementLocalTokenKey(key: string, amount: number, ttlSeconds: number, nowMs: number) {
  const existing = localTokenCounters.get(key);
  if (!existing || nowMs >= existing.resetAt) {
    capMap(localTokenCounters);
    localTokenCounters.set(key, { tokens: amount, resetAt: nowMs + ttlSeconds * 1000 });
  } else {
    existing.tokens += amount;
  }
}

/**
 * Records token usage against the provider aggregate daily counter and, when `model`
 * is specified, independent per-model daily (TPD) and 1-minute (TPM) counters.
 * Never throws; uses a tight 1.5s timeout so callers can safely await on serverless.
 */
export async function recordProviderTokens(
  provider: AiProviderId,
  tokens: number,
  model?: string
): Promise<void> {
  if (!Number.isFinite(tokens) || tokens <= 0) return;
  const amount = Math.floor(tokens);
  if (amount <= 0) return;

  const now = new Date();
  const day = getUtcDayBucket(now);
  const window = secondsUntilUtcMidnight(now, now.getTime());
  const safeModel = model ? sanitizeModelKey(model) : null;
  const minute = getUtcMinuteBucket(now);

  const providerKey = `provider-tokens:${provider}:${day}`;
  const modelKey = safeModel ? `model-tokens:${provider}:${safeModel}:${day}` : null;
  const minuteKey = safeModel ? `model-tpm:${provider}:${safeModel}:${minute.bucket}` : null;

  const redis = getValidatedRedisConfig();
  if (redis) {
    try {
      const prefix = getKeyPrefix();
      const cmds: Array<[string, ...Array<string | number>]> = [
        ['INCRBY', `${prefix}${providerKey}`, amount],
        ['EXPIRE', `${prefix}${providerKey}`, window, 'NX'],
      ];
      if (modelKey) {
        cmds.push(['INCRBY', `${prefix}${modelKey}`, amount]);
        cmds.push(['EXPIRE', `${prefix}${modelKey}`, window, 'NX']);
      }
      if (minuteKey) {
        cmds.push(['INCRBY', `${prefix}${minuteKey}`, amount]);
        cmds.push(['EXPIRE', `${prefix}${minuteKey}`, 120, 'NX']);
      }
      const res = await fetch(`${redis.url}/pipeline`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${redis.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(cmds),
        signal: AbortSignal.timeout(1500),
      });
      if (res.ok) {
        markRedisOk();
        return;
      }
      markRedisFail();
      emitThrottledWarning(
        `redis-tokens:${provider}:http`,
        `Provider token counter degraded to per-instance memory (${provider}, HTTP ${res.status}).`
      );
    } catch {
      markRedisFail();
      emitThrottledWarning(
        `redis-tokens:${provider}:error`,
        `Provider token counter degraded to per-instance memory (${provider}, network error).`
      );
    }
  } else if (isProductionLike()) {
    emitThrottledWarning(
      'redis-tokens:missing',
      'Distributed Redis missing in production; provider token counters are per-instance.'
    );
  }

  const nowMs = now.getTime();
  incrementLocalTokenKey(providerKey, amount, window, nowMs);
  if (modelKey) incrementLocalTokenKey(modelKey, amount, window, nowMs);
  if (minuteKey) incrementLocalTokenKey(minuteKey, amount, 120, nowMs);
}

/**
 * Temporarily places a provider/model pair on cooldown (clamped to 10–600s).
 */
export async function tripModelCooldown(
  provider: AiProviderId,
  model: string,
  seconds: number,
  reason: string
): Promise<void> {
  const clamped = Math.min(600, Math.max(10, Math.round(seconds)));
  const safeModel = sanitizeModelKey(model);
  const localKey = `cb:${provider}:${safeModel}`;
  capMap(localCooldowns);
  localCooldowns.set(localKey, Date.now() + clamped * 1000);

  emitThrottledWarning(
    localKey,
    `Model circuit breaker tripped (${provider}, ${clamped}s): ${reason.slice(0, 80)}`
  );

  const redis = getValidatedRedisConfig();
  if (!redis) {
    if (isProductionLike()) {
      emitThrottledWarning(
        'redis-cooldown:missing',
        'Distributed Redis missing in production; model cooldowns are per-instance.'
      );
    }
    return;
  }
  try {
    const redisKey = `${getKeyPrefix()}${localKey}`;
    const res = await fetch(`${redis.url}/pipeline`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${redis.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify([['SET', redisKey, '1', 'EX', clamped]]),
      signal: AbortSignal.timeout(1500),
    });
    if (!res.ok) {
      emitThrottledWarning(
        `redis-cooldown:${provider}:http`,
        `Model cooldown write degraded to per-instance memory (${provider}, HTTP ${res.status}).`
      );
    }
  } catch {
    emitThrottledWarning(
      `redis-cooldown:${provider}:error`,
      `Model cooldown write degraded to per-instance memory (${provider}, network error).`
    );
  }
}

export async function isModelOnCooldown(provider: AiProviderId, model: string): Promise<boolean> {
  const safeModel = sanitizeModelKey(model);
  const localKey = `cb:${provider}:${safeModel}`;
  const localUntil = localCooldowns.get(localKey);
  if (localUntil && Date.now() < localUntil) return true;
  if (localUntil) localCooldowns.delete(localKey);

  const redis = getValidatedRedisConfig();
  if (!redis) return false;
  try {
    const redisKey = encodeURIComponent(`${getKeyPrefix()}${localKey}`);
    const res = await fetch(`${redis.url}/get/${redisKey}`, {
      headers: { Authorization: `Bearer ${redis.token}` },
      signal: AbortSignal.timeout(1500),
    });
    if (!res.ok) {
      emitThrottledWarning(
        `redis-cooldown-read:${provider}:http`,
        `Model cooldown check degraded to per-instance memory (${provider}, HTTP ${res.status}).`
      );
      return false;
    }
    const data = (await res.json()) as { result?: unknown; error?: unknown } | null;
    return Boolean(data && !data.error && data.result !== null && data.result !== undefined);
  } catch {
    emitThrottledWarning(
      `redis-cooldown-read:${provider}:error`,
      `Model cooldown check degraded to per-instance memory (${provider}, network error).`
    );
    return false;
  }
}

async function getCounterByKey(localKey: string): Promise<number> {
  const redis = getValidatedRedisConfig();
  if (redis) {
    try {
      const redisKey = encodeURIComponent(`${getKeyPrefix()}${localKey}`);
      const res = await fetch(`${redis.url}/get/${redisKey}`, {
        headers: { Authorization: `Bearer ${redis.token}` },
        signal: AbortSignal.timeout(1500),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          result?: string | number | null;
          error?: unknown;
        } | null;
        if (data && !data.error) {
          if (data.result === null) return 0;
          const n = Number(data.result);
          if (Number.isSafeInteger(n) && n >= 0) return n;
        }
      }
    } catch {
      // Fall back to local counter
    }
  }
  const existing = localTokenCounters.get(localKey);
  if (!existing || Date.now() >= existing.resetAt) return 0;
  return existing.tokens;
}

async function getTokenCount(provider: AiProviderId, day: string): Promise<number> {
  return getCounterByKey(`provider-tokens:${provider}:${day}`);
}

export async function getModelTokenCount(
  provider: AiProviderId,
  model: string,
  day = getUtcDayBucket()
): Promise<number> {
  return getCounterByKey(`model-tokens:${provider}:${sanitizeModelKey(model)}:${day}`);
}

/**
 * Checks whether ALL supplied providers are at/above the hard threshold (or manually flagged).
 * Never exposes vendor or model names in the returned user-facing message.
 */
export async function checkAutoMaintenance(
  providers: AiProviderId[],
  manualMaintenance = false
): Promise<{
  underMaintenance: boolean;
  retryAfter: number;
  retryAfterIso: string;
  message: string;
}> {
  const now = new Date();
  const retryAfter = secondsUntilUtcMidnight(now, now.getTime());
  const retryAfterIso = nextUtcMidnightIso(now);
  const resetClock = formatUtcResetClock(retryAfterIso);
  const message = `AI capacity is temporarily under maintenance while resources refresh. Please try again after ${resetClock}.`;

  if (manualMaintenance) {
    return { underMaintenance: true, retryAfter, retryAfterIso, message };
  }
  if (providers.length === 0) {
    return { underMaintenance: false, retryAfter: 0, retryAfterIso, message: '' };
  }

  const day = getUtcDayBucket(now);
  const { hardPct } = getThresholds();
  const counts = await Promise.all(
    providers.map((provider) => getRateLimitCount(`provider:${provider}:${day}`, 'global'))
  );
  const allExhausted = providers.every((provider, idx) => {
    const hardLimit = Math.max(1, Math.floor((getProviderDailyLimit(provider) * hardPct) / 100));
    return (counts[idx] ?? 0) >= hardLimit;
  });

  return {
    underMaintenance: allExhausted,
    retryAfter: allExhausted ? retryAfter : 0,
    retryAfterIso,
    message: allExhausted ? message : '',
  };
}

/**
 * Returns live UTC-day utilization snapshots for the admin governance panel.
 */
export async function getProviderBudgetSnapshot(): Promise<ProviderBudgetStatus[]> {
  const now = new Date();
  const day = getUtcDayBucket(now);
  const retryAfterIso = nextUtcMidnightIso(now);
  const { softPct, hardPct } = getThresholds();

  const [counts, tokenCounts] = await Promise.all([
    Promise.all(
      ALL_PROVIDERS.map((provider) => getRateLimitCount(`provider:${provider}:${day}`, 'global'))
    ),
    Promise.all(ALL_PROVIDERS.map((provider) => getTokenCount(provider, day))),
  ]);

  const redisConfigured = Boolean(getValidatedRedisConfig());
  const storageMode: 'redis' | 'redis-degraded' | 'local-fallback' = !redisConfigured
    ? 'local-fallback'
    : lastRedisFailureMs > lastRedisSuccessMs && Date.now() - lastRedisFailureMs < 300_000
      ? 'redis-degraded'
      : 'redis';

  return ALL_PROVIDERS.map((provider, idx) => {
    const limit = getProviderDailyLimit(provider);
    const used = counts[idx] ?? 0;
    const hardLimit = Math.max(1, Math.floor((limit * hardPct) / 100));
    const softLimit = Math.max(1, Math.floor((limit * softPct) / 100));
    const softLimited = used >= softLimit;
    const killSwitched = isProviderDisabledByKillSwitch(provider);
    const autoMaintenance = used >= hardLimit || killSwitched;
    return {
      provider,
      used,
      limit,
      pct: limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0,
      softLimited,
      autoMaintenance,
      killSwitched,
      ...(autoMaintenance ? { retryAfterIso } : {}),
      tokensUsed: tokenCounts[idx] ?? 0,
      storageMode,
    };
  });
}

export function isFreeOnlyMode(): boolean {
  return process.env.ALLOW_PAID_INFERENCE?.trim().toLowerCase() !== 'true';
}

/**
 * Returns `0` when strict free-only mode is active; returns `null` when paid inference
 * is enabled so callers never misrepresent potentially billed spend as `$0`.
 */
export function resolveActualCostUsd(): number | null {
  return isFreeOnlyMode() ? 0 : null;
}

export function getModelFreeQuota(provider: AiProviderId, model: string): ModelFreeQuota | null {
  const key = `${provider}:${model.trim()}`;
  return MODEL_FREE_TIER_LIMITS[key] ?? null;
}

export function isApprovedFreeModel(
  provider: AiProviderId,
  model: string,
  options?: { isConfidential?: boolean }
): { allowed: boolean; reason?: 'paid_blocked' | 'confidential_blocked' } {
  const quota = getModelFreeQuota(provider, model);
  if (isFreeOnlyMode() && !quota) {
    return { allowed: false, reason: 'paid_blocked' };
  }
  if (options?.isConfidential && quota?.trainsOnData !== false) {
    return { allowed: false, reason: 'confidential_blocked' };
  }
  return { allowed: true };
}

async function reserveMinuteTokensAtomic(
  provider: AiProviderId,
  safeModel: string,
  minuteBucket: string,
  est: number,
  hardTpm: number,
  secondsLeft: number
): Promise<{ ok: boolean; retryAfter: number; unavailable?: boolean }> {
  if (est <= 0) return { ok: true, retryAfter: 0 };
  const localKey = `model-tpm-res:${provider}:${safeModel}:${minuteBucket}`;
  const redis = getValidatedRedisConfig();
  if (redis) {
    try {
      const redisKey = `${getKeyPrefix()}${localKey}`;
      const res = await fetch(`${redis.url}/pipeline`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${redis.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify([['EVAL', RESERVE_TPM_LUA, 1, redisKey, est, hardTpm, 120]]),
        signal: AbortSignal.timeout(1500),
      });
      if (res.ok) {
        const rows = (await res.json()) as Array<{
          result?: [number, number, number];
          error?: unknown;
        }> | null;
        const result = rows?.[0]?.result;
        if (Array.isArray(result) && !rows?.[0]?.error) {
          markRedisOk();
          return result[0] === 1
            ? { ok: true, retryAfter: 0 }
            : { ok: false, retryAfter: Math.max(1, Number(result[2]) || secondsLeft) };
        }
      }
      markRedisFail();
      if (isProductionLike()) return { ok: false, retryAfter: 60, unavailable: true };
    } catch {
      markRedisFail();
      if (isProductionLike()) return { ok: false, retryAfter: 60, unavailable: true };
    }
  } else if (isProductionLike()) {
    return { ok: false, retryAfter: 60, unavailable: true };
  }

  const nowMs = Date.now();
  const existing = localTokenCounters.get(localKey);
  const current = existing && nowMs < existing.resetAt ? existing.tokens : 0;
  if (current + est > hardTpm) return { ok: false, retryAfter: secondsLeft };
  incrementLocalTokenKey(localKey, est, 120, nowMs);
  return { ok: true, retryAfter: 0 };
}

/**
 * Reserves a call against BOTH the strict free-only policy, kill switches, and the per-(provider, model)
 * UTC daily request/token + atomic sliding 1-minute RPM/TPM budgets so free-tier exhaustion
 * never falls back to paid models or cross-blocks sibling models on the same provider.
 */
export async function reserveModelCall(
  provider: AiProviderId,
  model: string,
  options?: {
    signal?: AbortSignal;
    estimatedTokens?: number;
    isConfidential?: boolean;
  }
): Promise<ReserveProviderResult> {
  const now = new Date();
  const day = getUtcDayBucket(now);
  const window = secondsUntilUtcMidnight(now, now.getTime());
  const retryAfterIso = nextUtcMidnightIso(now);

  if (isProviderDisabledByKillSwitch(provider)) {
    return {
      ok: false,
      retryAfter: 300,
      retryAfterIso,
      underMaintenance: true,
      reason: 'maintenance',
    };
  }

  const policy = isApprovedFreeModel(provider, model, {
    isConfidential: options?.isConfidential,
  });
  if (!policy.allowed) {
    return {
      ok: false,
      retryAfter: window,
      retryAfterIso,
      underMaintenance: false,
      reason: policy.reason ?? 'paid_blocked',
    };
  }

  const quota = getModelFreeQuota(provider, model);
  if (quota) {
    const { hardPct } = getThresholds();
    const hardRpd = Math.max(1, Math.floor((quota.rpd * hardPct) / 100));
    const hardTpd = Math.max(1, Math.floor((quota.tpd * hardPct) / 100));
    const usedModelTokens = await getModelTokenCount(provider, model, day);
    const est = Math.max(0, Math.floor(options?.estimatedTokens ?? 0));
    if (usedModelTokens + est > hardTpd) {
      return {
        ok: false,
        retryAfter: window,
        retryAfterIso,
        nearLimit: true,
        underMaintenance: true,
        reason: 'token_budget',
      };
    }

    const safeModel = sanitizeModelKey(model);
    const minute = getUtcMinuteBucket(now);
    if (quota.tpm) {
      const hardTpm = Math.max(1, Math.floor((quota.tpm * hardPct) / 100));
      const tpmRes = await reserveMinuteTokensAtomic(
        provider,
        safeModel,
        minute.bucket,
        est,
        hardTpm,
        minute.secondsLeft
      );
      if (!tpmRes.ok) {
        return {
          ok: false,
          retryAfter: tpmRes.retryAfter,
          retryAfterIso: new Date(now.getTime() + tpmRes.retryAfter * 1000).toISOString(),
          nearLimit: !tpmRes.unavailable,
          underMaintenance: Boolean(tpmRes.unavailable),
          reason: tpmRes.unavailable ? 'unavailable' : 'token_budget',
        };
      }
    }

    if (quota.rpm) {
      const rpmRes = await checkRateLimit(
        `rpm:${provider}:${safeModel}:${minute.bucket}`,
        'global',
        quota.rpm,
        60,
        options?.signal,
        { failClosed: true, units: 1 }
      );
      if (!rpmRes.ok) {
        const unavailable = Boolean(rpmRes.unavailable);
        return {
          ok: false,
          retryAfter: Math.max(1, rpmRes.retryAfter),
          retryAfterIso: new Date(
            now.getTime() + Math.max(1, rpmRes.retryAfter) * 1000
          ).toISOString(),
          nearLimit: !unavailable,
          underMaintenance: unavailable,
          reason: unavailable ? 'unavailable' : 'budget',
        };
      }
    }

    const modelRes = await checkRateLimit(
      `model:${provider}:${safeModel}:${day}`,
      'global',
      hardRpd,
      window,
      options?.signal,
      { failClosed: true, units: 1 }
    );
    if (!modelRes.ok) {
      const unavailable = Boolean(modelRes.unavailable);
      return {
        ok: false,
        retryAfter: Math.max(1, modelRes.retryAfter),
        retryAfterIso,
        nearLimit: !unavailable,
        underMaintenance: true,
        reason: unavailable ? 'unavailable' : 'budget',
      };
    }
  }

  return reserveProviderCall(provider, options?.signal, 1, {
    model,
    isConfidential: options?.isConfidential,
  });
}

export function resetInMemoryProviderBudgets(): void {
  localCooldowns.clear();
  localTokenCounters.clear();
  lastAlertAt.clear();
  lastRedisFailureMs = 0;
  lastRedisSuccessMs = 0;
}
