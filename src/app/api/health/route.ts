import { NextResponse } from 'next/server';
import { isDistributedCacheConfigured } from '@/lib/cache/redisCache';
import { getClientIp, getRequestId, rateLimitedResponse } from '@/lib/security/http';
import { checkAutoMaintenance } from '@/lib/security/providerBudget';
import { checkRateLimit } from '@/lib/security/rateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const BACKEND_PROBE_TTL_MS = 10_000;
let backendCache: {
  url: string;
  status: 'ok' | 'degraded';
  latencyMs: number;
  expiresAt: number;
} | null = null;

/**
 * Lightweight uptime health endpoint for UptimeRobot / BetterStack monitoring.
 * Never exposes secrets, internal URLs, vendor names, stack traces, or env var values.
 */
export async function GET(req: Request) {
  const requestId = getRequestId(req);
  const limit = await checkRateLimit('health', getClientIp(req), 30, 60);
  if (!limit.ok) {
    const res = rateLimitedResponse('Too many health checks.', limit.retryAfter);
    res.headers.set('X-Request-Id', requestId);
    return res;
  }

  const startedAt = Date.now();
  const fastApiUrl = process.env.FASTAPI_URL?.trim().replace(/\/+$/, '') || '';

  let backendStatus: 'ok' | 'degraded' | 'unconfigured' = 'unconfigured';
  let backendLatencyMs: number | undefined;

  if (fastApiUrl) {
    const now = Date.now();
    if (backendCache && backendCache.url === fastApiUrl && now < backendCache.expiresAt) {
      backendStatus = backendCache.status;
      backendLatencyMs = backendCache.latencyMs;
    } else {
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
      backendCache = {
        url: fastApiUrl,
        status: backendStatus,
        latencyMs: backendLatencyMs,
        expiresAt: Date.now() + BACKEND_PROBE_TTL_MS,
      };
    }
  }

  let aiMaintenance = false;
  try {
    const maint = await checkAutoMaintenance(['gemini', 'groq', 'openrouter', 'cloudflare']);
    aiMaintenance = maint.underMaintenance;
  } catch {
    aiMaintenance = false;
  }

  const healthy = backendStatus !== 'degraded';
  return NextResponse.json(
    {
      status: healthy ? 'ok' : 'degraded',
      service: 'astrasai-web',
      backend: backendStatus,
      distributedState: isDistributedCacheConfigured(),
      aiMaintenance,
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
