import * as Sentry from '@sentry/nextjs';

interface Bucket {
  count: number;
  resetAt: number;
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
      const redisKey = `rl:${namespace}:${key}`;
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

/**
 * Global daily circuit breaker preventing distributed multi-IP abuse
 * from exhausting AI provider quotas.
 */
export async function checkGlobalDailyLimit(
  namespace: string,
  maxPerDay: number,
  signal?: AbortSignal
): Promise<RateLimitResult> {
  const now = new Date();
  const window = secondsUntilUtcMidnight(now);
  const result = await checkRateLimit(
    `global:${namespace}`,
    getUtcDayBucket(now),
    maxPerDay,
    window,
    signal
  );
  return result.ok ? result : { ok: false, retryAfter: secondsUntilUtcMidnight(now) };
}

export async function getRateLimitCount(namespace: string, key: string): Promise<number> {
  const redisUrl = process.env.UPSTASH_REDIS_REST_URL?.trim().replace(/\/+$/, '');
  const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();

  if (redisUrl && redisToken) {
    try {
      const redisKey = encodeURIComponent(`rl:${namespace}:${key}`);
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
  | { ok: true }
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
  for i, key in ipairs(KEYS) do
    local raw = redis.call('GET', key) or '0'
    local count = tonumber(raw)
    local limit = tonumber(ARGV[(i - 1) * 2 + 1])
    local window = tonumber(ARGV[(i - 1) * 2 + 2])
    if not count or (raw ~= '0' and not string.match(raw, '^[1-9][0-9]*$')) then
      return redis.error_reply('invalid quota counter')
    end
    if count >= limit then
      local ttl = redis.call('PTTL', key)
      return { i, ttl >= 0 and math.max(1, math.ceil(ttl / 1000)) or window }
    end
  end

  for i, key in ipairs(KEYS) do
    redis.call('INCR', key)
    redis.call('EXPIRE', key, ARGV[(i - 1) * 2 + 2], 'NX')
  end
  return { 0, 0 }
`;

export async function reserveAiQuota(
  tool: 'ask' | 'generate-demo',
  identity: string,
  limits: { cooldown: number; daily: number; global?: number; idempotencyKey?: string },
  signal: AbortSignal
): Promise<AiQuotaResult> {
  signal.throwIfAborted();
  const now = new Date();
  const day = getUtcDayBucket(now);
  const window = secondsUntilUtcMidnight(now);
  const quotas: AiQuotaBucket[] = [];
  if (tool === 'generate-demo' && limits.idempotencyKey) {
    quotas.push({
      key: `demo-idempotency:${identity}:${limits.idempotencyKey}`,
      limit: 1,
      window: 300,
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
  if (redisUrl && redisToken) {
    try {
      const response = await fetch(`${redisUrl}/pipeline`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${redisToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify([
          [
            'EVAL',
            RESERVE_AI_QUOTA,
            quotas.length,
            ...quotas.map(({ key }) => `rl:${key}`),
            ...quotas.flatMap(({ limit, window }) => [limit, window]),
          ],
        ]),
        signal: AbortSignal.any([signal, AbortSignal.timeout(2500)]),
      });

      if (response.ok) {
        const data = (await response.json()) as Array<{ result?: unknown; error?: unknown }> | null;
        const result =
          Array.isArray(data) && data.length === 1 && !data[0]?.error ? data[0]?.result : null;
        if (Array.isArray(result) && result.length === 2) {
          const [index, retryAfter] = result;
          if (index === 0 && retryAfter === 0) return { ok: true };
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
      } else {
        void response.body?.cancel().catch(() => {});
      }
    } catch {
      signal.throwIfAborted();
    }
    signal.throwIfAborted();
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
  for (const quota of quotas) {
    const bucket = buckets.get(quota.key);
    if (bucket && nowMs < bucket.resetAt) bucket.count += 1;
    else buckets.set(quota.key, { count: 1, resetAt: nowMs + quota.window * 1000 });
  }
  return { ok: true };
}

function reportAiQuotaUnavailable(): void {
  const now = Date.now();
  if (now - lastRedisAlertAt < 60_000) return;
  lastRedisAlertAt = now;
  Sentry.captureMessage('Distributed AI quota unavailable. Provider calls are paused.', 'warning');
}
