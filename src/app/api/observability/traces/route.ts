import { NextResponse } from 'next/server';
import { requireActiveUser } from '@/lib/auth/authorize';
import { exportOpenInferenceSpans } from '@/lib/observability/openInference';
import { exportOtlpSpans } from '@/lib/observability/tracing';

export const runtime = 'nodejs';

/**
 * Admin-only OpenInference / OTLP JSON trace export endpoint.
 * Zero external vendor lock-in; raw prompts, PII, and secrets are strictly redacted.
 */
export async function GET(req: Request) {
  const auth = await requireActiveUser(req, 'admin');
  if ('response' in auth && auth.response) return auth.response;

  const url = new URL(req.url);
  const format = url.searchParams.get('format') === 'otlp' ? 'otlp' : 'openinference';
  const rawLimit = Number(url.searchParams.get('limit') ?? 50);
  const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(Math.floor(rawLimit), 1), 200) : 50;

  const payload =
    format === 'otlp' ? exportOtlpSpans('astrasai-web', limit) : exportOpenInferenceSpans(limit);

  return NextResponse.json(payload, {
    headers: { 'Cache-Control': 'no-store' },
  });
}
