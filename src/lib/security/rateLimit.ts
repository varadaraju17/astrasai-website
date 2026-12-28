import { randomUUID } from 'node:crypto';
import * as Sentry from '@sentry/nextjs';

interface Bucket {
  count: number;
  resetAt: number;
  owner?: string;
}

const MAX_BUCKETS = 2000;
const buckets = new Map<string, Bucket>();
let lastRedisAlertAt = 0;

function isProductionLike(): boolean {
  return (
    process.env.NODE_ENV === 'production' ||
    process.env.VERCEL_ENV === 'production' ||
    process.env.VERCEL_ENV === 'preview'
  );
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

function hasAnyRedisEnv(): boolean {
  return Boolean(
    process.env.UPSTASH_REDIS_REST_URL?.trim() || process.env.UPSTASH_REDIS_REST_TOKEN?.trim()
  );
}

function pruneAndCapBuckets(now: number): void {
  if (buckets.size >= 500) {
    buckets.forEach((value, key) => {
      if (now >= value.resetAt) buckets.delete(key);
    });
  }
  while (buckets.size >= MAX_BUCKETS) {
    const oldestKey = buckets.keys().next().value;
    if (oldestKey === undefined) break;
    buckets.delete(oldestKey);
  }
}

function reportRedisDegradation(reason: string): void {
  const now = Date.now();
  if (now - lastRedisAlertAt < 60_000) return;
  lastRedisAlertAt = now;
  Sentry.captureMessage(`Rate limiter degraded to in-memory fallback: ${reason}`, 'warning');
}

export interface RateLimitResult {
  ok: boolean;
  retryAfter: number;
  unavailable?: boolean;
}

export interface CheckRateLimitOptions {
  failClosed?: boolean;
  units?: number;
}

function getRateLimitPrefix(): string {
  const custom = process.env.REDIS_KEY_PREFIX?.trim();
  if (custom) return `${custom.endsWith(':') ? custom : `${custom}:`}rl:`;
  return process.env.VERCEL_ENV === 'preview' ? 'staging:rl:' : 'rl:';
}

export function getUtcDayBucket(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

export function secondsUntilUtcMidnight(day = new Date(), now = Date.now()): number {
  const midnight = Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate() + 1);
  return Math.max(1, Math.ceil((midnight - now) / 1000));
}

// Atomic check-and-increment: never increments past maxRequests and repairs TTL === -1.
const CHECK_RATE_LIMIT_LUA = `
  local key = KEYS[1]
  local max_req = tonumber(ARGV[1])
  local window = tonumber(ARGV[2])
  local units = tonumber(ARGV[3])
  local raw = redis.call('GET', key)
  if raw and not string.match(raw, '^%d+$') then
    return redis.error_reply('invalid rate limit counter')
  end
  local current = tonumber(raw or '0')
  local ttl = redis.call('TTL', key)
  if current > 0 and ttl == -1 then
    redis.call('EXPIRE', key, window)
    ttl = window
  end
  if current + units > max_req then
    return { 0, ttl > 0 and ttl or window }
  end
  local next_val = redis.call('INCRBY', key, units)
  if next_val == units or ttl == -1 or ttl == -2 then
    redis.call('EXPIRE', key, window)
    ttl = window
  end
  return { 1, ttl > 0 and ttl or window }
`;

/**
 * Checks a fixed-window rate limit backed by Upstash Redis REST when
 * UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN are configured,
 * falling back cleanly to a capped in-memory Map in dev / outage scenarios.
 * When `options.failClosed` is true in production/preview, Redis unavailability denies requests.
 */
export async function checkRateLimit(
  namespace: string,
  key: string,
  maxRequests: number,
  windowSeconds: number,
  signal?: AbortSignal,
  options?: CheckRateLimitOptions
): Promise<RateLimitResult> {
  signal?.throwIfAborted();
  const safeWindow = Math.max(1, Math.floor(windowSeconds));
  const units =
    typeof options?.units === 'number' && Number.isSafeInteger(options.units) && options.units > 0
      ? options.units
      : 1;
  if (maxRequests <= 0 || units > maxRequests) return { ok: false, retryAfter: safeWindow };

  const failClosed = Boolean(options?.failClosed) && isProductionLike();
  const redis = getValidatedRedisConfig();

  if (redis) {
    try {
      const redisKey = `${getRateLimitPrefix()}${namespace}:${key}`;
      const res = await fetch(`${redis.url}/pipeline`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${redis.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify([
          ['EVAL', CHECK_RATE_LIMIT_LUA, 1, redisKey, maxRequests, safeWindow, units],
        ]),
        signal: AbortSignal.any([...(signal ? [signal] : []), AbortSignal.timeout(2500)]),
      });
      if (res.ok) {
        const data = (await res.json()) as Array<{ result?: unknown; error?: unknown }> | null;
        const result =
          Array.isArray(data) && data.length === 1 && !data[0]?.error ? data[0]?.result : undefined;
        if (Array.isArray(result) && result.length === 2) {
          const [allowed, ttl] = result;
          if (
            (allowed === 0 || allowed === 1) &&
            typeof ttl === 'number' &&
            Number.isSafeInteger(ttl) &&
            ttl >= 0
          ) {
            return allowed === 1
              ? { ok: true, retryAfter: 0 }
              : { ok: false, retryAfter: Math.max(1, ttl) };
          }
        }
        reportRedisDegradation('invalid pipeline results');
      } else {
        reportRedisDegradation(`HTTP ${res.status}`);
      }
    } catch (err) {
      signal?.throwIfAborted();
      reportRedisDegradation(err instanceof Error ? err.name : 'fetch_error');
    }
    if (failClosed) return { ok: false, retryAfter: 60, unavailable: true };
  } else if (failClosed) {
    reportRedisDegradation('redis_unconfigured');
    return { ok: false, retryAfter: 60, unavailable: true };
  }

  signal?.throwIfAborted();
  const now = Date.now();
  const bucketKey = `${namespace}:${key}`;
  const existing = buckets.get(bucketKey);

  if (!existing || now >= existing.resetAt) {
    pruneAndCapBuckets(now);
    buckets.set(bucketKey, { count: units, resetAt: now + safeWindow * 1000 });
    return { ok: true, retryAfter: 0 };
  }

  if (existing.count + units > maxRequests) {
    return {
      ok: false,
      retryAfter: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    };
  }

  existing.count += units;
  return { ok: true, retryAfter: 0 };
}

export async function getRateLimitCount(namespace: string, key: string): Promise<number> {
  const redis = getValidatedRedisConfig();

  if (redis) {
    try {
      const redisKey = encodeURIComponent(`${getRateLimitPrefix()}${namespace}:${key}`);
      const res = await fetch(`${redis.url}/get/${redisKey}`, {
        headers: { Authorization: `Bearer ${redis.token}` },
        signal: AbortSignal.timeout(2500),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          result?: string | number | null;
          error?: unknown;
        } | null;
        if (data && !data.error) {
          if (data.result === null) return 0;
          if (typeof data.result === 'string' || typeof data.result === 'number') {
            const count = Number(data.result);
            if (Number.isSafeInteger(count) && count >= 0) return count;
          }
        }
        reportRedisDegradation('invalid GET result');
      } else {
        reportRedisDegradation(`GET HTTP ${res.status}`);
      }
    } catch (err) {
      reportRedisDegradation(err instanceof Error ? `GET ${err.name}` : 'GET fetch_error');
    }
  }

  const existing = buckets.get(`${namespace}:${key}`);
  if (!existing || Date.now() >= existing.resetAt) return 0;
  return existing.count;
}

/**
 * Reserves a one-time idempotency key atomically using Redis `SET key 1 EX ttl NX`.
 * Falls back to a capped in-memory map in local development/test only.
 */
export async function reserveIdempotencyKey(
  namespace: string,
  key: string,
  ttlSeconds: number,
  signal?: AbortSignal
): Promise<'acquired' | 'duplicate' | 'unavailable'> {
  signal?.throwIfAborted();
  const safeTtl = Math.max(1, Math.floor(ttlSeconds));
  const redis = getValidatedRedisConfig();

  if (redis) {
    try {
      const redisKey = `${getRateLimitPrefix()}idem:${namespace}:${key}`;
      const res = await fetch(`${redis.url}/pipeline`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${redis.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify([['SET', redisKey, '1', 'EX', safeTtl, 'NX']]),
        signal: AbortSignal.any([...(signal ? [signal] : []), AbortSignal.timeout(2500)]),
      });
      if (res.ok) {
        const data = (await res.json()) as Array<{ result?: unknown; error?: unknown }> | null;
        if (Array.isArray(data) && data.length === 1 && !data[0]?.error) {
          if (data[0]?.result === 'OK') return 'acquired';
          if (data[0]?.result === null) return 'duplicate';
        }
        reportRedisDegradation('invalid idempotency SET result');
      } else {
        reportRedisDegradation(`idempotency HTTP ${res.status}`);
      }
    } catch (err) {
      signal?.throwIfAborted();
      reportRedisDegradation(
        err instanceof Error ? `idempotency ${err.name}` : 'idempotency error'
      );
    }
    return 'unavailable';
  }

  if (hasAnyRedisEnv() || isProductionLike()) {
    reportRedisDegradation('idempotency redis_unavailable');
    return 'unavailable';
  }

  const now = Date.now();
  const bucketKey = `idem:${namespace}:${key}`;
  const existing = buckets.get(bucketKey);
  if (existing && now < existing.resetAt) return 'duplicate';
  pruneAndCapBuckets(now);
  buckets.set(bucketKey, { count: 1, resetAt: now + safeTtl * 1000 });
  return 'acquired';
}

export function resetInMemoryRateLimits(): void {
  buckets.clear();
  lastRedisAlertAt = 0;
}

type AiQuotaBlock = 'duplicate' | 'cooldown' | 'daily' | 'global';
type AiQuotaResult =
  | { ok: true; refund?: () => Promise<boolean> }
  | { ok: false; reason: AiQuotaBlock; retryAfter: number }
  | { ok: false; reason: 'unavailable' };

interface AiQuotaBucket {
  key: string;
  limit: number;
  window: number;
  reason: AiQuotaBlock;
}

// Check every bucket before reserving capacity in any bucket. Redis executes
// the script without interleaving admissions from other application instances.
const RESERVE_AI_QUOTA = `
  local receipt = ARGV[1]
  local count_keys = receipt == '' and #KEYS or #KEYS - 1
  for i = 1, count_keys do
    local key = KEYS[i]
    local offset = (i - 1) * 3 + 1
    local raw = redis.call('GET', key)
    local kind = ARGV[offset + 3]
    local numeric = kind == 'daily' or kind == 'global'
    if numeric and raw and not string.match(raw, '^%d+$') then
      return redis.error_reply('invalid quota counter')
    end
    local count = numeric and tonumber(raw or '0') or (raw and 1 or 0)
    if count >= tonumber(ARGV[offset + 1]) then
      local ttl = redis.call('PTTL', key)
      return { i, ttl >= 0 and math.max(1, math.ceil(ttl / 1000)) or tonumber(ARGV[offset + 2]) }
    end
  end
  for i = 1, count_keys do
    local key = KEYS[i]
    local offset = (i - 1) * 3 + 1
    local kind = ARGV[offset + 3]
    if kind == 'daily' or kind == 'global' then
      redis.call('INCR', key)
      redis.call('EXPIRE', key, ARGV[offset + 2], 'NX')
    else
      redis.call('SET', key, receipt == '' and '1' or receipt, 'EX', ARGV[offset + 2])
    end
  end
  if receipt ~= '' then redis.call('SET', KEYS[#KEYS], '1', 'EX', 120) end
  return { 0, 0 }
`;

// Keep the idempotency marker. Refund only the reservation owned by this receipt.
const REFUND_AI_QUOTA = `
  if redis.call('DEL', KEYS[#KEYS]) == 0 then return 0 end
  for i = 1, #KEYS - 1 do
    local kind = ARGV[i + 2]
    local current = redis.call('GET', KEYS[i])
    if kind == 'cooldown' and current == ARGV[1] then
      redis.call('DEL', KEYS[i])
    elseif kind == 'duplicate' and ARGV[2] == 'release' and current == ARGV[1] then
      redis.call('DEL', KEYS[i])
    elseif kind == 'daily' or kind == 'global' then
      local value = tonumber(current or '0')
      if value and value > 0 then redis.call('DECR', KEYS[i]) end
    end
  end
  return 1
`;

export async function reserveAiQuota(
  tool: 'ask' | 'generate-demo',
  identity: string,
  limits: { cooldown: number; daily: number; global?: number; idempotencyKey?: string },
  signal: AbortSignal
): Promise<AiQuotaResult> {
  signal.throwIfAborted();
  const now = new Date();
  const receipt = tool === 'generate-demo' ? randomUUID() : '';
  const day = getUtcDayBucket(now);
  const window = secondsUntilUtcMidnight(now);
  const quotas: AiQuotaBucket[] = [];
  if (tool === 'generate-demo' && limits.idempotencyKey) {
    quotas.push({
      key: `demo-idempotency:${identity}:${limits.idempotencyKey}`,
      limit: 1,
      window: 86_400,
      reason: 'duplicate',
    });
  }
  if (limits.cooldown > 0) {
    quotas.push({
      key: `${tool}-cd:${identity}`,
      limit: 1,
      window: limits.cooldown,
      reason: 'cooldown',
    });
  }
  const dailyNamespace = tool === 'ask' ? 'ask-day' : 'demo-day';
  quotas.push({
    key: `${dailyNamespace}:${day}:${identity}`,
    limit: limits.daily,
    window,
    reason: 'daily',
  });
  if (limits.global !== undefined) {
    quotas.push({ key: `global:${tool}:${day}`, limit: limits.global, window, reason: 'global' });
  }

  const invalid = quotas.find(({ limit }) => !Number.isSafeInteger(limit) || limit <= 0);
  if (invalid) return { ok: false, reason: invalid.reason, retryAfter: invalid.window };

  const denied = (quota: AiQuotaBucket, retryAfter: number): AiQuotaResult => ({
    ok: false,
    reason: quota.reason,
    retryAfter:
      quota.reason === 'daily' || quota.reason === 'global'
        ? secondsUntilUtcMidnight(now)
        : retryAfter,
  });

  const redis = getValidatedRedisConfig();
  const rlPrefix = getRateLimitPrefix();
  const keys = quotas.map(({ key }) => `${rlPrefix}${key}`);
  if (receipt) keys.push(`${rlPrefix}demo-reservation:${receipt}`);
  if (redis) {
    const execute = async (
      script: string,
      args: (number | string)[],
      requestSignal: AbortSignal
    ) => {
      const response = await fetch(`${redis.url}/pipeline`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${redis.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify([['EVAL', script, keys.length, ...keys, ...args]]),
        signal: requestSignal,
      });
      if (!response.ok) {
        void response.body?.cancel().catch(() => {});
        return undefined;
      }
      const data = (await response.json()) as Array<{ result?: unknown; error?: unknown }> | null;
      return Array.isArray(data) && data.length === 1 && !data[0]?.error
        ? data[0]?.result
        : undefined;
    };
    const reconcile = async (releaseIdempotency = false) => {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const result = await execute(
            REFUND_AI_QUOTA,
            [
              receipt,
              releaseIdempotency ? 'release' : 'keep',
              ...quotas.map(({ reason }) => reason),
            ],
            AbortSignal.timeout(1000)
          );
          if (result === 0 || result === 1) return true;
        } catch {
          // Both attempts consume the same receipt, so a lost response cannot cause a double refund.
        }
      }
      return false;
    };
    try {
      const result = await execute(
        RESERVE_AI_QUOTA,
        [receipt, ...quotas.flatMap(({ limit, window: w, reason }) => [limit, w, reason])],
        AbortSignal.any([signal, AbortSignal.timeout(2500)])
      );
      if (Array.isArray(result) && result.length === 2) {
        const [index, retryAfter] = result;
        if (index === 0 && retryAfter === 0) {
          if (!receipt) return { ok: true };
          return { ok: true, refund: () => reconcile() };
        }
        if (
          Number.isSafeInteger(index) &&
          index >= 1 &&
          index <= quotas.length &&
          Number.isSafeInteger(retryAfter) &&
          retryAfter >= 1
        ) {
          return denied(quotas[index - 1], retryAfter);
        }
      }
    } catch {
      // The caller did not dispatch a provider without a reservation response.
    }
    if (receipt) await reconcile(true);
    signal.throwIfAborted();
    reportAiQuotaUnavailable();
    return { ok: false, reason: 'unavailable' };
  }

  if (hasAnyRedisEnv() || isProductionLike()) {
    reportAiQuotaUnavailable();
    return { ok: false, reason: 'unavailable' };
  }

  const nowMs = now.getTime();
  pruneAndCapBuckets(nowMs);
  for (const quota of quotas) {
    const bucket = buckets.get(quota.key);
    if (bucket && nowMs < bucket.resetAt && bucket.count >= quota.limit) {
      return denied(quota, Math.max(1, Math.ceil((bucket.resetAt - nowMs) / 1000)));
    }
  }
  const admittedBuckets = new Map<string, Bucket>();
  for (const quota of quotas) {
    const bucket = buckets.get(quota.key);
    const live =
      bucket && nowMs < bucket.resetAt
        ? bucket
        : { count: 0, resetAt: nowMs + quota.window * 1000 };
    live.count += 1;
    if (quota.reason === 'cooldown') live.owner = receipt;
    buckets.set(quota.key, live);
    if (receipt) admittedBuckets.set(quota.key, live);
  }
  if (!receipt) return { ok: true };
  return {
    ok: true,
    refund: async () => {
      for (const quota of quotas) {
        const original = admittedBuckets.get(quota.key);
        if (!original || original !== buckets.get(quota.key) || original.resetAt <= Date.now())
          continue;
        if (quota.reason === 'cooldown' && original.owner === receipt) buckets.delete(quota.key);
        if (quota.reason === 'daily' || quota.reason === 'global')
          original.count = Math.max(0, original.count - 1);
      }
      admittedBuckets.clear();
      return true;
    },
  };
}

function reportAiQuotaUnavailable(): void {
  const now = Date.now();
  if (now - lastRedisAlertAt < 60_000) return;
  lastRedisAlertAt = now;
  Sentry.captureMessage('Distributed AI quota unavailable. Provider calls are paused.', 'warning');
}
