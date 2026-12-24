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

export function getUtcDayBucket(): string {
  return new Date().toISOString().slice(0, 10);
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
  windowSeconds: number
): Promise<RateLimitResult> {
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
        signal: AbortSignal.timeout(2500),
      });
      if (res.ok) {
        const data = (await res.json()) as Array<{ result?: number }>;
        const count = Number(data?.[0]?.result ?? 1);
        const ttl = Math.max(1, Number(data?.[2]?.result ?? windowSeconds));
        if (count > maxRequests) {
          return { ok: false, retryAfter: ttl };
        }
        return { ok: true, retryAfter: 0 };
      }
      reportRedisDegradation(`HTTP ${res.status}`);
    } catch (err) {
      reportRedisDegradation(err instanceof Error ? err.name : 'fetch_error');
    }
  }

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
 * from exhausting free-tier or paid AI provider quotas.
 */
export async function checkGlobalDailyLimit(
  namespace: string,
  maxPerDay: number
): Promise<RateLimitResult> {
  if (maxPerDay <= 0) return { ok: false, retryAfter: 3600 };
  return checkRateLimit(`global:${namespace}`, getUtcDayBucket(), maxPerDay, 86_400);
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
        const data = (await res.json()) as { result?: string | number | null };
        const n = Number(data?.result ?? 0);
        return Number.isFinite(n) && n > 0 ? n : 0;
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
