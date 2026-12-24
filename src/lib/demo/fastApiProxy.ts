import type { DemoInput } from '@/types';
import { buildSignedContextHeaders, type AuthenticatedUser } from '@/lib/auth/session';
import { logAiTelemetry } from '@/lib/ai/telemetry';
import { sanitizeGeneratedHtml, validatePreviewHtmlStructure } from '@/lib/demo/htmlSanitizer';

export type FastApiProxyResult =
  | {
      kind: 'ok';
      html: string;
      referenceStatus?: 'used' | 'unavailable';
      referenceNote?: string;
    }
  | {
      kind: 'passthrough_error';
      status: number;
      error: string;
      retryAfter?: number;
    }
  | { kind: 'fallback' };

export async function proxyGenerateDemoToFastApi(params: {
  fastApiUrl: string;
  user: AuthenticatedUser;
  ip: string;
  requestId: string;
  input: DemoInput;
  referenceUrl: string;
}): Promise<FastApiProxyResult> {
  const start = Date.now();
  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'x-forwarded-for': params.ip,
      ...buildSignedContextHeaders(params.user, params.requestId),
    };

    const proxyRes = await fetch(`${params.fastApiUrl}/api/v1/generate-demo`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        ...params.input,
        referenceUrl: params.referenceUrl,
      }),
      signal: AbortSignal.timeout(55000),
    });

    if (proxyRes.status === 400 || proxyRes.status === 422 || proxyRes.status === 429) {
      const errJson = (await proxyRes.json().catch(() => null)) as {
        error?: string;
        detail?: string;
        retryAfter?: number;
      } | null;
      const retryAfter = Number(proxyRes.headers.get('retry-after') || errJson?.retryAfter || 30);
      logAiTelemetry({
        requestId: params.requestId,
        route: '/api/generate-demo',
        provider: 'fastapi',
        model: 'proxy',
        latencyMs: Date.now() - start,
        ok: false,
        fallbackReason: `http_${proxyRes.status}`,
      });
      return {
        kind: 'passthrough_error',
        status: proxyRes.status,
        error: errJson?.error || errJson?.detail || 'Request could not be processed.',
        ...(proxyRes.status === 429 ? { retryAfter } : {}),
      };
    }

    if (proxyRes.ok) {
      const json = (await proxyRes.json()) as {
        html?: string;
        referenceStatus?: 'used' | 'unavailable';
        referenceNote?: string;
      };
      if (json.html) {
        const safeHtml = sanitizeGeneratedHtml(json.html);
        if (validatePreviewHtmlStructure(safeHtml).valid) {
          logAiTelemetry({
            requestId: params.requestId,
            route: '/api/generate-demo',
            provider: 'fastapi',
            model: 'proxy',
            latencyMs: Date.now() - start,
            ok: true,
          });
          return {
            kind: 'ok',
            html: safeHtml,
            referenceStatus: json.referenceStatus,
            referenceNote: json.referenceNote,
          };
        }
      }
    }

    logAiTelemetry({
      requestId: params.requestId,
      route: '/api/generate-demo',
      provider: 'fastapi',
      model: 'proxy',
      latencyMs: Date.now() - start,
      ok: false,
      fallbackReason: `fallback_http_${proxyRes.status}`,
    });
  } catch (err) {
    logAiTelemetry({
      requestId: params.requestId,
      route: '/api/generate-demo',
      provider: 'fastapi',
      model: 'proxy',
      latencyMs: Date.now() - start,
      ok: false,
      fallbackReason: err instanceof Error ? err.name : 'proxy_error',
    });
  }
  return { kind: 'fallback' };
}
