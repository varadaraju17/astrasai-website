import crypto from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { GET as healthGet } from '@/app/api/health/route';
import { logEvent } from '@/lib/observability/logger';
import {
  enqueueBackgroundJob,
  isQStashConfigured,
  verifyQStashSignature,
} from '@/lib/queue/qstash';
import {
  getProviderBudgetSnapshot,
  resetInMemoryProviderBudgets,
} from '@/lib/security/providerBudget';

function signFakeQStashJwt(params: {
  secret: string;
  rawBody: string;
  sub: string;
  exp: number;
  alg?: string;
}): string {
  const b64u = (buf: Buffer | string) =>
    Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const header = b64u(JSON.stringify({ alg: params.alg ?? 'HS256', typ: 'JWT' }));
  const bodyHash = b64u(crypto.createHash('sha256').update(params.rawBody, 'utf8').digest());
  const payload = b64u(
    JSON.stringify({
      iss: 'Upstash',
      sub: params.sub,
      exp: params.exp,
      body: bodyHash,
    })
  );
  const sig = b64u(
    crypto.createHmac('sha256', params.secret).update(`${header}.${payload}`).digest()
  );
  return `${header}.${payload}.${sig}`;
}

describe('Observability & Health upgrades', () => {
  it('returns 200 OK with correlated X-Request-Id when backend URL is unset', async () => {
    const prev = process.env.FASTAPI_URL;
    delete process.env.FASTAPI_URL;
    try {
      const req = new Request('http://localhost:3000/api/health', {
        headers: { 'x-request-id': 'req_test_123456' },
      });
      const res = await healthGet(req);
      expect(res.status).toBe(200);
      expect(res.headers.get('X-Request-Id')).toBe('req_test_123456');
      const data = (await res.json()) as { status: string; backend: string; requestId: string };
      expect(data.status).toBe('ok');
      expect(data.backend).toBe('unconfigured');
      expect(data.requestId).toBe('req_test_123456');
    } finally {
      if (prev !== undefined) process.env.FASTAPI_URL = prev;
    }
  });

  it('emits structured JSON logs without crashing', () => {
    const spy = vi.spyOn(console, 'info').mockImplementation(() => {});
    try {
      logEvent({ event: 'unit_test', requestId: 'req-abc', status: 'ok', latencyMs: 12 });
      expect(spy).toHaveBeenCalledOnce();
      const parsed = JSON.parse(String(spy.mock.calls[0][0])) as {
        service: string;
        event: string;
        requestId: string;
        latencyMs: number;
      };
      expect(parsed).toMatchObject({
        service: 'astrasai-web',
        event: 'unit_test',
        requestId: 'req-abc',
        latencyMs: 12,
      });
    } finally {
      spy.mockRestore();
    }
  });
});

describe('QStash background queue helper', () => {
  it('returns unconfigured cleanly when QSTASH_TOKEN is absent', async () => {
    const prevToken = process.env.QSTASH_TOKEN;
    delete process.env.QSTASH_TOKEN;
    try {
      expect(isQStashConfigured()).toBe(false);
      const res = await enqueueBackgroundJob({
        targetPath: '/api/jobs/whatsapp-process',
        payload: { test: true },
        requestId: 'req-q-1',
      });
      expect(res).toEqual({ queued: false, reason: 'unconfigured' });
    } finally {
      if (prevToken !== undefined) process.env.QSTASH_TOKEN = prevToken;
    }
  });

  it('verifies HS256 signatures with key rotation and rejects tampered bodies/expired tokens', () => {
    const now = 1_800_000_000;
    const url = 'https://astrasai.in/api/jobs/whatsapp-process';
    const rawBody = JSON.stringify({ entry: [] });
    const sigCurrent = signFakeQStashJwt({
      secret: 'current_key_secret',
      rawBody,
      sub: url,
      exp: now + 60,
    });
    const sigNext = signFakeQStashJwt({
      secret: 'next_key_secret',
      rawBody,
      sub: url,
      exp: now + 60,
    });
    const sigExpired = signFakeQStashJwt({
      secret: 'current_key_secret',
      rawBody,
      sub: url,
      exp: now - 30,
    });
    const sigNoneAlg = signFakeQStashJwt({
      secret: 'current_key_secret',
      rawBody,
      sub: url,
      exp: now + 60,
      alg: 'none',
    });

    expect(
      verifyQStashSignature({
        signature: sigCurrent,
        rawBody,
        expectedUrl: url,
        signingKeys: ['current_key_secret', 'next_key_secret'],
        nowSeconds: now,
      })
    ).toBe(true);
    expect(
      verifyQStashSignature({
        signature: sigNext,
        rawBody,
        expectedUrl: url,
        signingKeys: ['current_key_secret', 'next_key_secret'],
        nowSeconds: now,
      })
    ).toBe(true);
    expect(
      verifyQStashSignature({
        signature: sigCurrent,
        rawBody: '{"tampered":true}',
        expectedUrl: url,
        signingKeys: ['current_key_secret'],
        nowSeconds: now,
      })
    ).toBe(false);
    expect(
      verifyQStashSignature({
        signature: sigExpired,
        rawBody,
        expectedUrl: url,
        signingKeys: ['current_key_secret'],
        nowSeconds: now,
      })
    ).toBe(false);
    expect(
      verifyQStashSignature({
        signature: sigNoneAlg,
        rawBody,
        expectedUrl: url,
        signingKeys: ['current_key_secret'],
        nowSeconds: now,
      })
    ).toBe(false);
  });
});

describe('Provider budget storageMode telemetry', () => {
  it('reports local-fallback when Redis env vars are unset', async () => {
    const prevUrl = process.env.UPSTASH_REDIS_REST_URL;
    const prevToken = process.env.UPSTASH_REDIS_REST_TOKEN;
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
    resetInMemoryProviderBudgets();
    try {
      const snapshot = await getProviderBudgetSnapshot();
      expect(snapshot.length).toBeGreaterThan(0);
      expect(snapshot.every((s) => s.storageMode === 'local-fallback')).toBe(true);
    } finally {
      if (prevUrl !== undefined) process.env.UPSTASH_REDIS_REST_URL = prevUrl;
      if (prevToken !== undefined) process.env.UPSTASH_REDIS_REST_TOKEN = prevToken;
    }
  });
});
