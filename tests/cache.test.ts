import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildCacheKey,
  cacheDelete,
  cacheGet,
  cacheSet,
  cacheWrap,
  hashCacheKey,
  resetInMemoryCache,
} from '@/lib/cache/redisCache';

describe('redisCache (in-memory fallback)', () => {
  const prevUrl = process.env.UPSTASH_REDIS_REST_URL;
  const prevToken = process.env.UPSTASH_REDIS_REST_TOKEN;

  beforeEach(() => {
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
    resetInMemoryCache();
  });

  afterEach(() => {
    if (prevUrl === undefined) delete process.env.UPSTASH_REDIS_REST_URL;
    else process.env.UPSTASH_REDIS_REST_URL = prevUrl;
    if (prevToken === undefined) delete process.env.UPSTASH_REDIS_REST_TOKEN;
    else process.env.UPSTASH_REDIS_REST_TOKEN = prevToken;
    vi.useRealTimers();
    resetInMemoryCache();
  });

  it('produces deterministic namespaced SHA-256 keys', () => {
    const h1 = hashCacheKey('https://example.com');
    const h2 = hashCacheKey('https://example.com');
    const h3 = hashCacheKey('https://other.com');
    expect(h1).toBe(h2);
    expect(h1).toHaveLength(24);
    expect(h1).not.toBe(h3);
    expect(buildCacheKey('ref', h1)).toBe(`astras:cache:v1:ref:${h1}`);
  });

  it('stores, reads, expires, and deletes values cleanly', async () => {
    vi.useFakeTimers();
    const key = buildCacheKey('test', 'k1');
    await cacheSet(key, { hello: 'world' }, 10);
    expect(await cacheGet<{ hello: string }>(key)).toEqual({ hello: 'world' });

    vi.advanceTimersByTime(10_500);
    expect(await cacheGet(key)).toBeNull();

    await cacheSet(key, { hello: 'again' }, 60);
    await cacheDelete(key);
    expect(await cacheGet(key)).toBeNull();
  });

  it('cacheWrap memoizes hits and respects shouldCache predicate', async () => {
    const loader = vi.fn(async () => ({ count: 42 }));
    const key = buildCacheKey('wrap', 'hit');

    const first = await cacheWrap(key, 60, loader);
    const second = await cacheWrap(key, 60, loader);
    expect(first).toEqual({ value: { count: 42 }, hit: false });
    expect(second).toEqual({ value: { count: 42 }, hit: true });
    expect(loader).toHaveBeenCalledTimes(1);

    const errLoader = vi.fn(async () => 'error: failed');
    const errKey = buildCacheKey('wrap', 'skip');
    await cacheWrap(errKey, 60, errLoader, (v) => !v.startsWith('error:'));
    await cacheWrap(errKey, 60, errLoader, (v) => !v.startsWith('error:'));
    expect(errLoader).toHaveBeenCalledTimes(2);
  });
});
