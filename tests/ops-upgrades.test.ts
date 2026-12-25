import { describe, expect, it, vi } from 'vitest';
import { GET as healthGet } from '@/app/api/health/route';
import { logEvent } from '@/lib/observability/logger';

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
