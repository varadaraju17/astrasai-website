import type { DemoInput, TokenUsage } from '@/types';
import { buildSignedContextHeaders, type AuthenticatedUser } from '@/lib/auth/session';
import { logAiTelemetry } from '@/lib/ai/telemetry';
import { sanitizeGeneratedHtml, validatePreviewHtmlStructure } from '@/lib/demo/htmlSanitizer';

export type FastApiProxyResult =
  | {
      kind: 'ok';
      html: string;
      usage?: TokenUsage;
      referenceStatus?: 'used' | 'unavailable';
      referenceNote?: string;
    }
  | {
      kind: 'passthrough_error';
      status: number;
      error: string;
      retryAfter?: number;
    }
  | { kind: 'fallback' }
  | { kind: 'unconfirmed' };

export async function proxyGenerateDemoToFastApi(params: {
  fastApiUrl: string;
  user: AuthenticatedUser;
  ip: string;
  requestId: string;
  input: DemoInput;
  referenceUrl: string;
  signal: AbortSignal;
  backendTimeoutMs?: number;
}): Promise<FastApiProxyResult> {
  const start = Date.now();
  try {
    params.signal.throwIfAborted();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'x-forwarded-for': params.ip,
      ...(params.backendTimeoutMs
        ? { 'X-Generation-Timeout-Ms': String(params.backendTimeoutMs) }
        : {}),
      ...buildSignedContextHeaders(params.user, params.requestId),
    };

    const proxyRes = await fetch(`${params.fastApiUrl}/api/v1/generate-demo`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        ...params.input,
        referenceUrl: params.referenceUrl,
      }),
      signal: params.signal,
    });

    if (proxyRes.status === 400 || proxyRes.status === 422 || proxyRes.status === 429) {
      const errJson = (await proxyRes.json().catch(() => null)) as {
        error?: string;
        detail?: string;
        retryAfter?: number;
      } | null;
      const reportedRetry = Number(proxyRes.headers.get('retry-after') || errJson?.retryAfter);
      const retryAfter =
        Number.isSafeInteger(reportedRetry) && reportedRetry > 0 ? reportedRetry : 30;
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
        error:
          typeof errJson?.error === 'string'
            ? errJson.error
            : typeof errJson?.detail === 'string'
              ? errJson.detail
              : 'Request could not be processed.',
        ...(proxyRes.status === 429 ? { retryAfter } : {}),
      };
    }

    if (proxyRes.ok) {
      const json = (await proxyRes.json()) as {
        html?: string;
        usage?: TokenUsage;
        referenceStatus?: 'used' | 'unavailable';
        referenceNote?: string;
      };
      if (typeof json?.html === 'string') {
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
            usage: readTokenUsage(json.usage),
            referenceStatus: json.referenceStatus,
            referenceNote: json.referenceNote,
          };
        }
      }
    }

    if (!proxyRes.ok) void proxyRes.body?.cancel().catch(() => {});
    logAiTelemetry({
      requestId: params.requestId,
      route: '/api/generate-demo',
      provider: 'fastapi',
      model: 'proxy',
      latencyMs: Date.now() - start,
      ok: false,
      fallbackReason: `proxy_http_${proxyRes.status}`,
    });
    return proxyRes.status === 504 ? { kind: 'unconfirmed' } : { kind: 'fallback' };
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
    return { kind: 'unconfirmed' };
  }
}

function readTokenUsage(usage: TokenUsage | undefined): TokenUsage | undefined {
  if (!usage) return undefined;
  const { promptTokens, completionTokens, totalTokens } = usage;
  if (
    ![promptTokens, completionTokens, totalTokens].every(
      (count) => typeof count === 'number' && Number.isSafeInteger(count) && count >= 0
    )
  ) {
    return undefined;
  }
  return { promptTokens, completionTokens, totalTokens };
}
