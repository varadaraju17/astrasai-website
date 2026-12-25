import { NextResponse } from 'next/server';
import { getRequestId } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Lightweight uptime health endpoint for UptimeRobot / BetterStack monitoring.
 * Never exposes secrets, internal URLs, stack traces, or env var values.
 */
export async function GET(req: Request) {
  const requestId = getRequestId(req);
  const startedAt = Date.now();
  const fastApiUrl = process.env.FASTAPI_URL?.trim().replace(/\/+$/, '') || '';

  let backendStatus: 'ok' | 'degraded' | 'unconfigured' = 'unconfigured';
  let backendLatencyMs: number | undefined;

  if (fastApiUrl) {
    const t0 = Date.now();
    try {
      const res = await fetch(`${fastApiUrl}/health`, {
        headers: { 'X-Request-Id': requestId },
        signal: AbortSignal.timeout(4000),
      });
      backendLatencyMs = Date.now() - t0;
      backendStatus = res.ok ? 'ok' : 'degraded';
    } catch {
      backendLatencyMs = Date.now() - t0;
      backendStatus = 'degraded';
    }
  }

  const healthy = backendStatus !== 'degraded';
  return NextResponse.json(
    {
      status: healthy ? 'ok' : 'degraded',
      service: 'astrasai-web',
      backend: backendStatus,
      ...(typeof backendLatencyMs === 'number' ? { backendLatencyMs } : {}),
      latencyMs: Date.now() - startedAt,
      requestId,
      timestamp: new Date().toISOString(),
    },
    {
      status: healthy ? 200 : 503,
      headers: {
        'Cache-Control': 'no-store',
        'X-Request-Id': requestId,
      },
    }
  );
}
