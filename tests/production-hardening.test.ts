import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { isDistributedCacheConfigured } from '@/lib/cache/redisCache';
import { clearSpans, flushSpansToOtlp, startSpan } from '@/lib/observability/tracing';

describe('Production hardening & UX baseline', () => {
  it('replaced web_wordpress.png with optimized web_wordpress.webp and removed the png', () => {
    const pngPath = path.join(process.cwd(), 'public/services/sub/web_wordpress.png');
    const webpPath = path.join(process.cwd(), 'public/services/sub/web_wordpress.webp');
    const dataFile = fs.readFileSync(
      path.join(process.cwd(), 'src/data/services/webAndApps.ts'),
      'utf8'
    );

    expect(fs.existsSync(pngPath)).toBe(false);
    expect(fs.existsSync(webpPath)).toBe(true);
    expect(dataFile).toContain('/services/sub/web_wordpress.webp');
    expect(dataFile).not.toContain('/services/sub/web_wordpress.png');
  });

  it('ships route-level skeleton loaders and smooth reduced-motion-safe template transition', () => {
    for (const rel of [
      'src/components/ui/PageSkeleton.tsx',
      'src/app/workspace/loading.tsx',
      'src/app/tools/loading.tsx',
      'src/app/dashboard/loading.tsx',
      'src/app/template.tsx',
      'src/lib/hooks/useDebounce.ts',
    ]) {
      expect(fs.existsSync(path.join(process.cwd(), rel)), `Missing ${rel}`).toBe(true);
    }
  });

  it('uses next/dynamic with skeleton fallback on heavy workspace studio pages', () => {
    for (const rel of [
      'src/app/workspace/workflows/page.tsx',
      'src/app/workspace/canvas/page.tsx',
      'src/app/workspace/observability/page.tsx',
    ]) {
      const src = fs.readFileSync(path.join(process.cwd(), rel), 'utf8');
      expect(src).toContain("import dynamic from 'next/dynamic'");
      expect(src).toContain('PageSkeleton');
    }
  });

  it('reports distributedState safely via isDistributedCacheConfigured()', () => {
    const prevUrl = process.env.UPSTASH_REDIS_REST_URL;
    const prevToken = process.env.UPSTASH_REDIS_REST_TOKEN;
    try {
      delete process.env.UPSTASH_REDIS_REST_URL;
      delete process.env.UPSTASH_REDIS_REST_TOKEN;
      expect(isDistributedCacheConfigured()).toBe(false);

      process.env.UPSTASH_REDIS_REST_URL = 'https://example.upstash.io';
      process.env.UPSTASH_REDIS_REST_TOKEN = 'test-token';
      expect(isDistributedCacheConfigured()).toBe(true);
    } finally {
      if (prevUrl === undefined) delete process.env.UPSTASH_REDIS_REST_URL;
      else process.env.UPSTASH_REDIS_REST_URL = prevUrl;
      if (prevToken === undefined) delete process.env.UPSTASH_REDIS_REST_TOKEN;
      else process.env.UPSTASH_REDIS_REST_TOKEN = prevToken;
    }
  });

  it('flushes buffered spans to OTLP/HTTP endpoint when configured and degrades silently on error', async () => {
    clearSpans();
    const unconfigured = await flushSpansToOtlp({ env: {} });
    expect(unconfigured).toEqual({ exported: false, count: 0, reason: 'unconfigured' });

    const span = startSpan('hardening.test', { kind: 'INTERNAL', attributes: { ok: true } });
    span.end('OK');

    const mockFetch = vi.fn().mockResolvedValueOnce(new Response('{}', { status: 200 }));
    const exported = await flushSpansToOtlp({
      env: {
        OTEL_EXPORTER_OTLP_ENDPOINT: 'https://otlp.example.com',
        OTEL_EXPORTER_OTLP_HEADERS: 'Authorization=Bearer secret-token',
      },
      fetchImpl: mockFetch as unknown as typeof fetch,
    });
    expect(exported).toEqual({ exported: true, count: 1, status: 200 });
    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [url, init] = mockFetch.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://otlp.example.com/v1/traces');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer secret-token');

    const failingFetch = vi.fn().mockRejectedValueOnce(new Error('network down'));
    const failed = await flushSpansToOtlp({
      env: { OTEL_EXPORTER_OTLP_ENDPOINT: 'https://otlp.example.com' },
      fetchImpl: failingFetch as unknown as typeof fetch,
    });
    expect(failed.exported).toBe(false);
    expect(failed.reason).toBe('network_error');
  });
});
