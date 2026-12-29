import { beforeEach, describe, expect, it } from 'vitest';
import {
  clearSpans,
  createTraceparent,
  exportOtlpSpans,
  formatTraceparent,
  getRecentSpans,
  parseTraceparent,
  startSpan,
  withSpan,
} from '@/lib/observability/tracing';

describe('tracing (V4.4 W3C traceparent + OTLP-shaped exporter)', () => {
  beforeEach(() => {
    clearSpans();
  });

  it('parses valid W3C traceparent headers and rejects malformed or zero IDs', () => {
    const ctx = createTraceparent();
    const header = formatTraceparent(ctx);
    expect(parseTraceparent(header)).toEqual(ctx);
    expect(parseTraceparent('00-00000000000000000000000000000000-1234567890abcdef-01')).toBeNull();
    expect(parseTraceparent('invalid')).toBeNull();
    expect(parseTraceparent(null)).toBeNull();
  });

  it('propagates traceId to child spans and redacts sensitive attributes', () => {
    const parent = startSpan('http.request', {
      kind: 'SERVER',
      attributes: {
        route: '/api/brain',
        apiKey: 'secret-value-123',
        userEmail: 'alice@example.com',
      },
    });
    const child = startSpan('rag.search', {
      parent: parent.traceparent,
      attributes: { prompt: 'do not log', topK: 5 },
    });
    child.addEvent('cache.miss', { token: 'abc' });
    const childRecord = child.end('OK');
    const parentRecord = parent.end('OK');

    expect(childRecord.traceId).toBe(parentRecord.traceId);
    expect(childRecord.parentSpanId).toBe(parentRecord.spanId);
    expect(parentRecord.attributes.apiKey).toBe('[REDACTED]');
    expect(parentRecord.attributes.userEmail).toBe('[REDACTED]');
    expect(childRecord.attributes.prompt).toBe('[REDACTED]');
    expect(childRecord.attributes.topK).toBe(5);
    expect(childRecord.events[0].attributes?.token).toBe('[REDACTED]');
  });

  it('records OK and ERROR spans through withSpan and exports OTLP JSON', async () => {
    const val = await withSpan('brain.route', async (s) => {
      s.setAttribute('intent', 'seo_audit');
      return 42;
    });
    expect(val).toBe(42);

    await expect(
      withSpan('tool.fail', async () => {
        throw new Error('upstream timeout');
      })
    ).rejects.toThrow('upstream timeout');

    const spans = getRecentSpans();
    expect(spans).toHaveLength(2);
    expect(spans[0].status).toBe('OK');
    expect(spans[1].status).toBe('ERROR');
    expect(spans[1].errorMessage).toContain('upstream timeout');

    const otlp = exportOtlpSpans('astrasai-web');
    expect(otlp.resourceSpans).toHaveLength(1);
    expect(otlp.resourceSpans[0].scopeSpans[0].spans).toHaveLength(2);
    expect(otlp.resourceSpans[0].scopeSpans[0].spans[1].status.code).toBe(2);
  });
});
