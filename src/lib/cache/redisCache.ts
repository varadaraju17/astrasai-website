import crypto from 'node:crypto';
import * as Sentry from '@sentry/nextjs';

const CACHE_PREFIX = 'astras:cache:v1:';
const MAX_MEMORY_ENTRIES = 200;
const REDIS_TIMEOUT_MS = 2500;

interface MemoryEntry {
  json: string;
  expiresAt: number;
}

const memoryStore = new Map<string, MemoryEntry>();
let lastRedisWarnAt = 0;

function getRedisConfig(): { url: string; token: string } | null {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim().replace(/\/+$/, '') || '';
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim() || '';
  if (!url || !token || url.includes('your_')) return null;
  return { url, token };
}

/**
 * Returns true when a shared distributed cache backend is configured, meaning
 * horizontal serverless instances do not rely on process-local fallback memory.
 */
export function isDistributedCacheConfigured(): boolean {
  return getRedisConfig() !== null;
}

function reportCacheDegradation(reason: string): void {
  const now = Date.now();
  if (now - lastRedisWarnAt < 60_000) return;
  lastRedisWarnAt = now;
  Sentry.captureMessage(`Cache degraded to in-memory fallback: ${reason}`, 'warning');
}

function pruneMemory(now: number): void {
  memoryStore.forEach((entry, key) => {
    if (now >= entry.expiresAt) memoryStore.delete(key);
  });
  while (memoryStore.size >= MAX_MEMORY_ENTRIES) {
    const oldestKey = memoryStore.keys().next().value;
    if (!oldestKey) break;
    memoryStore.delete(oldestKey);
  }
}

export function hashCacheKey(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex').slice(0, 24);
}

function getRedisEnvPrefix(): string {
  const custom = process.env.REDIS_KEY_PREFIX?.trim();
  if (custom) return custom.endsWith(':') ? custom : `${custom}:`;
  return process.env.VERCEL_ENV === 'preview' ? 'staging:' : '';
}

export function buildCacheKey(namespace: string, identifier: string): string {
  return `${getRedisEnvPrefix()}${CACHE_PREFIX}${namespace}:${identifier}`;
}

export async function cacheGet<T>(key: string, signal?: AbortSignal): Promise<T | null> {
  signal?.throwIfAborted();
  const redis = getRedisConfig();
  if (redis) {
    try {
      const res = await fetch(`${redis.url}/get/${encodeURIComponent(key)}`, {
        headers: { Authorization: `Bearer ${redis.token}` },
        signal: AbortSignal.any([
          ...(signal ? [signal] : []),
          AbortSignal.timeout(REDIS_TIMEOUT_MS),
        ]),
      });
      if (res.ok) {
        const payload = (await res.json()) as { result?: string | null; error?: unknown } | null;
        if (payload && !payload.error) {
          if (typeof payload.result === 'string') return JSON.parse(payload.result) as T;
          if (payload.result === null) return null;
        }
        reportCacheDegradation('invalid GET result');
      } else {
        reportCacheDegradation(`GET HTTP ${res.status}`);
      }
    } catch (err) {
      signal?.throwIfAborted();
      reportCacheDegradation(err instanceof Error ? err.name : 'get_error');
    }
  }

  const entry = memoryStore.get(key);
  if (!entry) return null;
  if (Date.now() >= entry.expiresAt) {
    memoryStore.delete(key);
    return null;
  }
  try {
    return JSON.parse(entry.json) as T;
  } catch {
    memoryStore.delete(key);
    return null;
  }
}

export async function cacheSet<T>(key: string, value: T, ttlSeconds: number): Promise<void> {
  if (ttlSeconds <= 0) return;
  let json: string;
  try {
    json = JSON.stringify(value);
  } catch {
    return;
  }

  const redis = getRedisConfig();
  if (redis) {
    try {
      const res = await fetch(`${redis.url}/pipeline`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${redis.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify([['SET', key, json, 'EX', Math.ceil(ttlSeconds)]]),
        signal: AbortSignal.timeout(REDIS_TIMEOUT_MS),
      });
      if (res.ok) {
        const data = (await res.json()) as Array<{ result?: string; error?: unknown }> | null;
        if (
          Array.isArray(data) &&
          data.length === 1 &&
          !data[0]?.error &&
          data[0]?.result === 'OK'
        ) {
          return;
        }
        reportCacheDegradation('invalid SET pipeline result');
      } else {
        reportCacheDegradation(`SET HTTP ${res.status}`);
      }
    } catch (err) {
      reportCacheDegradation(err instanceof Error ? err.name : 'set_error');
    }
  }

  const now = Date.now();
  pruneMemory(now);
  memoryStore.set(key, { json, expiresAt: now + ttlSeconds * 1000 });
}

export async function cacheDelete(key: string): Promise<void> {
  memoryStore.delete(key);
  const redis = getRedisConfig();
  if (!redis) return;
  try {
    await fetch(`${redis.url}/del/${encodeURIComponent(key)}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${redis.token}` },
      signal: AbortSignal.timeout(REDIS_TIMEOUT_MS),
    });
  } catch {
    // Non-blocking invalidation
  }
}

export async function cacheWrap<T>(
  key: string,
  ttlSeconds: number,
  loader: () => Promise<T>,
  shouldCache: (value: T) => boolean = (value) => value !== null && value !== undefined
): Promise<{ value: T; hit: boolean }> {
  const cached = await cacheGet<T>(key);
  if (cached !== null) {
    return { value: cached, hit: true };
  }
  const value = await loader();
  if (shouldCache(value)) {
    await cacheSet(key, value, ttlSeconds);
  }
  return { value, hit: false };
}

export function resetInMemoryCache(): void {
  memoryStore.clear();
  lastRedisWarnAt = 0;
}
