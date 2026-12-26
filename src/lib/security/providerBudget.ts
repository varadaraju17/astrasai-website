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

const DEFAULT_PROVIDER_LIMITS: Record<AiProviderId, number> = {
  gemini: 800,
  groq: 1500,
  openrouter: 400,
  cloudflare: 300,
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
  reason?: 'budget' | 'maintenance' | 'unavailable';
}

export interface ProviderBudgetStatus {
  provider: AiProviderId;
  used: number;
  limit: number;
  pct: number;
  softLimited?: boolean;
  autoMaintenance?: boolean;
  retryAfterIso?: string;
  tokensUsed?: number;
  storageMode?: 'redis' | 'local-fallback';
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
  return model.trim().toLowerCase().replace(/[^a-z0-9._:-]/g, '_').slice(0, 80) || 'default';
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

/**
 * Reserves slot(s) against the provider-wide UTC daily budget (including retries,
 * fallbacks, and routing calls) enforcing soft/hard maintenance thresholds.
 */
export async function reserveProviderCall(
  provider: AiProviderId,
  signal?: AbortSignal,
  units = 1
): Promise<ReserveProviderResult> {
  const now = new Date();
  const day = getUtcDayBucket(now);
  const window = secondsUntilUtcMidnight(now, now.getTime());
  const retryAfterIso = nextUtcMidnightIso(now);
  const limit = getProviderDailyLimit(provider);
  const { softPct, hardPct } = getThresholds();
  const hardLimit = Math.max(1, Math.floor((limit * hardPct) / 100));
  const softLimit = Math.max(1, Math.floor((limit * softPct) / 100));

  const res = await checkRateLimit(`provider:${provider}:${day}`, 'global', hardLimit, window, signal, {
    failClosed: true,
    units,
  });

  if (!res.ok) {
    const unavailable = res.retryAfter === 60 && window > 120;
    emitThrottledWarning(
      `${provider}:${unavailable ? 'unavailable' : 'hard'}:${day}`,
      unavailable
        ? `AI capacity check unavailable for slot ${provider}.`
        : `AI provider daily hard threshold (${hardPct}%) reached for ${provider}.`
    );
    return {
      ok: false,
      retryAfter: unavailable ? res.retryAfter : Math.max(1, res.retryAfter),
      retryAfterIso,
      nearLimit: !unavailable,
      underMaintenance: true,
      reason: unavailable ? 'unavailable' : 'budget',
    };
  }

  let nearLimit = false;
  try {
    const used = await getRateLimitCount(`provider:${provider}:${day}`, 'global');
    if (used >= softLimit) {
      nearLimit = true;
      emitThrottledWarning(
        `${provider}:soft:${day}`,
        `AI provider daily soft threshold (${softPct}%) crossed for ${provider}.`
      );
    }
  } catch {
    // Best-effort soft-threshold inspection never fails an admitted reservation.
  }

  return { ok: true, retryAfter: 0, nearLimit };
}

/**
 * Records best-effort token usage against the provider's daily UTC token counter.
 * Never throws or blocks request completion.
 */
export async function recordProviderTokens(provider: AiProviderId, tokens: number): Promise<void> {
  if (!Number.isFinite(tokens) || tokens <= 0) return;
  const amount = Math.floor(tokens);
  if (amount <= 0) return;

  const now = new Date();
  const day = getUtcDayBucket(now);
  const window = secondsUntilUtcMidnight(now, now.getTime());
  const redis = getValidatedRedisConfig();

  if (redis) {
    try {
      const redisKey = `${getKeyPrefix()}provider-tokens:${provider}:${day}`;
      const res = await fetch(`${redis.url}/pipeline`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${redis.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify([
          ['INCRBY', redisKey, amount],
          ['EXPIRE', redisKey, window, 'NX'],
        ]),
        signal: AbortSignal.timeout(2000),
      });
      if (res.ok) return;
      emitThrottledWarning(
        `redis-tokens:${provider}:http`,
        `Provider token counter degraded to per-instance memory (${provider}, HTTP ${res.status}).`
      );
    } catch {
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

  const key = `provider-tokens:${provider}:${day}`;
  const nowMs = now.getTime();
  const existing = localTokenCounters.get(key);
  if (!existing || nowMs >= existing.resetAt) {
    capMap(localTokenCounters);
    localTokenCounters.set(key, { tokens: amount, resetAt: nowMs + window * 1000 });
  } else {
    existing.tokens += amount;
  }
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

async function getTokenCount(provider: AiProviderId, day: string): Promise<number> {
  const redis = getValidatedRedisConfig();
  if (redis) {
    try {
      const redisKey = encodeURIComponent(`${getKeyPrefix()}provider-tokens:${provider}:${day}`);
      const res = await fetch(`${redis.url}/get/${redisKey}`, {
        headers: { Authorization: `Bearer ${redis.token}` },
        signal: AbortSignal.timeout(2000),
      });
      if (res.ok) {
        const data = (await res.json()) as { result?: string | number | null; error?: unknown } | null;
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
  const existing = localTokenCounters.get(`provider-tokens:${provider}:${day}`);
  if (!existing || Date.now() >= existing.resetAt) return 0;
  return existing.tokens;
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

  const storageMode: 'redis' | 'local-fallback' = getValidatedRedisConfig()
    ? 'redis'
    : 'local-fallback';

  return ALL_PROVIDERS.map((provider, idx) => {
    const limit = getProviderDailyLimit(provider);
    const used = counts[idx] ?? 0;
    const hardLimit = Math.max(1, Math.floor((limit * hardPct) / 100));
    const softLimit = Math.max(1, Math.floor((limit * softPct) / 100));
    const softLimited = used >= softLimit;
    const autoMaintenance = used >= hardLimit;
    return {
      provider,
      used,
      limit,
      pct: limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0,
      softLimited,
      autoMaintenance,
      ...(autoMaintenance ? { retryAfterIso } : {}),
      tokensUsed: tokenCounts[idx] ?? 0,
      storageMode,
    };
  });
}

export function resetInMemoryProviderBudgets(): void {
  localCooldowns.clear();
  localTokenCounters.clear();
  lastAlertAt.clear();
}
