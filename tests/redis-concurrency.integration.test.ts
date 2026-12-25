import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { promisify } from 'node:util';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getRateLimitCount, getUtcDayBucket, reserveAiQuota } from '@/lib/security/rateLimit';

const port = process.env.ASTRAS_REDIS_TEST_PORT;
const cli = process.env.ASTRAS_REDIS_TEST_CLI;
const execute = promisify(execFile);

describe.skipIf(!port || !/^\d{4,5}$/.test(port) || !cli)('AI admission on local Redis', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  function fixture(dropFirstResponse = false) {
    let drop = dropFirstResponse;
    vi.stubEnv('UPSTASH_REDIS_REST_URL', 'https://redis-fixture.invalid');
    vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', 'local-fixture');
    vi.stubGlobal('fetch', async (input: string, init?: RequestInit) => {
      const url = new URL(input);
      if (url.hostname !== 'redis-fixture.invalid') throw new Error('Unexpected network call');
      const path = url.pathname;
      const [command] =
        path === '/pipeline'
          ? (JSON.parse(String(init?.body)) as (string | number)[][])
          : [['GET', decodeURIComponent(path.slice('/get/'.length))]];
      const { stdout } = await execute(cli!, [
        '-h',
        '127.0.0.1',
        '-p',
        port!,
        '--json',
        ...command.map(String),
      ]);
      if (drop) {
        drop = false;
        throw new Error('Fixture lost the admission response after Redis committed');
      }
      const result: unknown = JSON.parse(stdout);
      return Response.json(path === '/pipeline' ? [{ result }] : { result });
    });
  }

  it('admits one concurrent logical request and refunds its quota at most once', async () => {
    fixture();
    const user = randomUUID();
    const key = randomUUID();
    const signal = new AbortController().signal;
    const limits = { cooldown: 60, daily: 1, global: 5000, idempotencyKey: key };
    const attempts = await Promise.all(
      Array.from({ length: 10 }, () => reserveAiQuota('generate-demo', user, limits, signal))
    );
    expect(attempts.filter((attempt) => attempt.ok)).toHaveLength(1);
    expect(
      attempts.filter((attempt) => !attempt.ok && attempt.reason === 'duplicate')
    ).toHaveLength(9);
    const admitted = attempts.find((attempt) => attempt.ok);
    if (!admitted?.refund) throw new Error('Missing refund receipt');
    await Promise.all([admitted.refund(), admitted.refund(), admitted.refund()]);
    expect(await getRateLimitCount(`demo-day:${getUtcDayBucket()}`, user)).toBe(0);
    expect(await reserveAiQuota('generate-demo', user, limits, signal)).toMatchObject({
      reason: 'duplicate',
    });
    expect(
      await reserveAiQuota(
        'generate-demo',
        user,
        { ...limits, idempotencyKey: randomUUID() },
        signal
      )
    ).toMatchObject({ ok: true });
  });

  it('reconciles a committed reservation when the admission reply is lost', async () => {
    fixture(true);
    const user = randomUUID();
    const limits = { cooldown: 60, daily: 1, global: 5000, idempotencyKey: randomUUID() };
    const signal = new AbortController().signal;
    expect(await reserveAiQuota('generate-demo', user, limits, signal)).toMatchObject({
      reason: 'unavailable',
    });
    expect(await getRateLimitCount(`demo-day:${getUtcDayBucket()}`, user)).toBe(0);
    expect(await reserveAiQuota('generate-demo', user, limits, signal)).toMatchObject({ ok: true });
  });
});
