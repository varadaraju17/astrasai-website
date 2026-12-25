import { randomUUID } from 'node:crypto';
import * as Sentry from '@sentry/nextjs';

interface Bucket {
  count: number;
  resetAt: number;
  owner?: string;
}

const buckets = new Map<string, Bucket>();
let lastRedisAlertAt = 0;

function pruneExpired(now: number): void {
  if (buckets.size < 500) return;
  buckets.forEach((value, key) => {
    if (now >= value.resetAt) buckets.delete(key);
  });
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
}

function getRateLimitPrefix(): string {
  const custom = process.env.REDIS_KEY_PREFIX?.trim();
  if (custom) return `${custom.endsWith(':') ? custom : `${custom}:`}rl:`;
  return process.env.VERCEL_ENV === 'preview' ? 'staging:rl:' : 'rl:';
}

export function getUtcDayBucket(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

function secondsUntilUtcMidnight(day: Date, now = Date.now()): number {
  const midnight = Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate() + 1);
  return Math.max(1, Math.ceil((midnight - now) / 1000));
}

/**
 * Checks a fixed-window rate limit backed by Upstash Redis REST when
 * UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN are configured,
 * falling back cleanly to a pruned in-memory Map in dev / outage scenarios.
 */
export async function checkRateLimit(
  namespace: string,
  key: string,
  maxRequests: number,
  windowSeconds: number,
  signal?: AbortSignal
): Promise<RateLimitResult> {
  signal?.throwIfAborted();
  if (maxRequests <= 0) return { ok: false, retryAfter: windowSeconds };
  const redisUrl = process.env.UPSTASH_REDIS_REST_URL?.trim().replace(/\/+$/, '');
  const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();

  if (redisUrl && redisToken) {
    try {
      const redisKey = `${getRateLimitPrefix()}${namespace}:${key}`;
      const res = await fetch(`${redisUrl}/pipeline`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${redisToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify([
          ['INCR', redisKey],
          ['EXPIRE', redisKey, windowSeconds, 'NX'],
          ['TTL', redisKey],
        ]),
        signal: AbortSignal.any([...(signal ? [signal] : []), AbortSignal.timeout(2500)]),
      });
      if (res.ok) {
        const data = (await res.json()) as Array<{ result?: number; error?: unknown }> | null;
        const count = data?.[0]?.result;
        const expiry = data?.[1]?.result;
        const ttl = data?.[2]?.result;
        if (
          Array.isArray(data) &&
          data.length === 3 &&
          data.every((command) => command && !command.error) &&
          typeof count === 'number' &&
          Number.isSafeInteger(count) &&
          count >= 1 &&
          (expiry === 0 || expiry === 1) &&
          typeof ttl === 'number' &&
          Number.isSafeInteger(ttl) &&
          ttl >= 0
        ) {
          return count > maxRequests
            ? { ok: false, retryAfter: Math.max(1, ttl) }
            : { ok: true, retryAfter: 0 };
        }
        reportRedisDegradation('invalid pipeline results');
      } else {
        reportRedisDegradation(`HTTP ${res.status}`);
      }
    } catch (err) {
      signal?.throwIfAborted();
      reportRedisDegradation(err instanceof Error ? err.name : 'fetch_error');
    }
  }

  signal?.throwIfAborted();
  const now = Date.now();
  pruneExpired(now);
  const bucketKey = `${namespace}:${key}`;
  const existing = buckets.get(bucketKey);

  if (!existing || now >= existing.resetAt) {
    buckets.set(bucketKey, { count: 1, resetAt: now + windowSeconds * 1000 });
    return { ok: true, retryAfter: 0 };
  }

  if (existing.count >= maxRequests) {
    return {
      ok: false,
      retryAfter: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    };
  }

  existing.count += 1;
  return { ok: true, retryAfter: 0 };
}

export async function getRateLimitCount(namespace: string, key: string): Promise<number> {
  const redisUrl = process.env.UPSTASH_REDIS_REST_URL?.trim().replace(/\/+$/, '');
  const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();

  if (redisUrl && redisToken) {
    try {
      const redisKey = encodeURIComponent(`${getRateLimitPrefix()}${namespace}:${key}`);
      const res = await fetch(`${redisUrl}/get/${redisKey}`, {
        headers: { Authorization: `Bearer ${redisToken}` },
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
      }
    } catch {
      // Fall back to in-memory bucket
    }
  }

  const existing = buckets.get(`${namespace}:${key}`);
  if (!existing || Date.now() >= existing.resetAt) return 0;
  return existing.count;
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

  const redisUrl = process.env.UPSTASH_REDIS_REST_URL?.trim().replace(/\/+$/, '');
  const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  const rlPrefix = getRateLimitPrefix();
  const keys = quotas.map(({ key }) => `${rlPrefix}${key}`);
  if (receipt) keys.push(`${rlPrefix}demo-reservation:${receipt}`);
  if (redisUrl && redisToken) {
    const execute = async (
      script: string,
      args: (number | string)[],
      requestSignal: AbortSignal
    ) => {
      const response = await fetch(`${redisUrl}/pipeline`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${redisToken}`, 'Content-Type': 'application/json' },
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
        [receipt, ...quotas.flatMap(({ limit, window, reason }) => [limit, window, reason])],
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

  if (
    redisUrl ||
    redisToken ||
    process.env.VERCEL_ENV === 'production' ||
    process.env.VERCEL_ENV === 'preview'
  ) {
    reportAiQuotaUnavailable();
    return { ok: false, reason: 'unavailable' };
  }

  const nowMs = now.getTime();
  pruneExpired(nowMs);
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
