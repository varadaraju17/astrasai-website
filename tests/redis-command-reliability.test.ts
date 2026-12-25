import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cacheGet, cacheSet, resetInMemoryCache } from '@/lib/cache/redisCache';
import {
  checkRateLimit,
  getRateLimitCount,
  reserveAiQuota,
  resetInMemoryRateLimits,
} from '@/lib/security/rateLimit';

vi.mock('@sentry/nextjs', () => ({ captureMessage: vi.fn() }));

beforeEach(() => {
  vi.stubEnv('UPSTASH_REDIS_REST_URL', 'https://redis.example');
  vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', 'test-token');
  resetInMemoryRateLimits();
  resetInMemoryCache();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('Upstash command results', () => {
  it('degrades on pipeline command errors and preserves quota enforcement in memory', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json([{ error: 'ERR command denied' }, { result: 0 }, { result: -1 }])
      )
    );
    expect(await checkRateLimit('ask-cd', 'user', 1, 30)).toEqual({ ok: true, retryAfter: 0 });
    expect(await checkRateLimit('ask-cd', 'user', 1, 30)).toEqual({ ok: false, retryAfter: 30 });
    expect(await getRateLimitCount('ask-cd', 'user')).toBe(1);
  });

  it('preserves fallback cache writes and reads when Redis returns command errors with HTTP 200', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) =>
        Response.json(
          url.endsWith('/pipeline')
            ? [{ error: 'ERR command denied' }]
            : { error: 'ERR command denied' }
        )
      )
    );
    await cacheSet('key', { useful: true }, 60);
    expect(await cacheGet('key')).toEqual({ useful: true });
  });

  it('uses UTC midnight for user and global reset values even if Redis has an older TTL', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-24T23:59:58.500Z'));
    const fetchStub = vi.fn(async (_url: string, _options: RequestInit) =>
      Response.json([{ result: [3, 3600] }])
    );
    vi.stubGlobal('fetch', fetchStub);

    const signal = new AbortController().signal;
    const limits = { cooldown: 10, daily: 1, global: 1 };
    expect(await reserveAiQuota('ask', 'user', limits, signal)).toEqual({
      ok: false,
      reason: 'global',
      retryAfter: 2,
    });
    const [[command, , count, ...args]] = JSON.parse(String(fetchStub.mock.calls[0][1].body));
    expect(command).toBe('EVAL');
    expect(count).toBe(3);
    expect(args).toEqual([
      'rl:ask-cd:user',
      'rl:ask-day:2026-12-24:user',
      'rl:global:ask:2026-12-24',
      '',
      1,
      10,
      'cooldown',
      1,
      2,
      'daily',
      1,
      2,
      'global',
    ]);
    fetchStub.mockResolvedValueOnce(Response.json([{ result: [2, 3600] }]));
    expect(await reserveAiQuota('ask', 'user', limits, signal)).toEqual({
      ok: false,
      reason: 'daily',
      retryAfter: 2,
    });
  });

  it('fails closed when configured Redis cannot confirm the AI reservation', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json([{ error: 'ERR script rejected' }]))
    );
    expect(
      await reserveAiQuota(
        'ask',
        'user',
        { cooldown: 10, daily: 5, global: 100 },
        new AbortController().signal
      )
    ).toEqual({ ok: false, reason: 'unavailable' });
  });

  it('does not spend per-user buckets when global capacity rejects a local reservation', async () => {
    vi.stubEnv('UPSTASH_REDIS_REST_URL', '');
    vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', '');
    const signal = new AbortController().signal;
    const limits = { cooldown: 10, daily: 1, global: 1 };

    expect(await reserveAiQuota('ask', 'first-user', limits, signal)).toEqual({ ok: true });
    expect(await reserveAiQuota('ask', 'second-user', limits, signal)).toMatchObject({
      ok: false,
      reason: 'global',
    });
    expect(await reserveAiQuota('ask', 'second-user', { ...limits, global: 2 }, signal)).toEqual({
      ok: true,
    });
  });
});
