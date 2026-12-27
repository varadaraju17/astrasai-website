import { NextResponse } from 'next/server';
import { requireActiveUser } from '@/lib/auth/authorize';
import { executeWorkflow } from '@/lib/workflows/engine';
import { workflowRunRequestSchema } from '@/lib/workflows/types';
import {
  forbiddenOriginResponse,
  getRequestId,
  isAllowedOrigin,
  payloadTooLargeResponse,
  rateLimitedResponse,
  readJsonWithLimit,
} from '@/lib/security/http';
import { checkRateLimit, getUtcDayBucket } from '@/lib/security/rateLimit';
import { getSystemSettings, isFeatureEnabled } from '@/lib/system/settings';

export async function POST(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
  const auth = await requireActiveUser(req);
  if ('response' in auth) return auth.response;

  const isAdmin = auth.user.role === 'admin';
  try {
    const settings = await getSystemSettings();
    if (!isFeatureEnabled(settings, 'workflow_studio') && !isAdmin) {
      return NextResponse.json(
        { error: 'Workflow Studio is currently disabled behind a feature flag.' },
        { status: 503 }
      );
    }
  } catch {
    return NextResponse.json({ error: 'Platform settings unavailable.' }, { status: 503 });
  }

  const dailyLimit = isAdmin ? 100 : auth.user.plan === 'pro' ? 30 : 10;
  const quota = await checkRateLimit(
    `wf-day:${getUtcDayBucket()}`,
    auth.user.uid,
    dailyLimit,
    86_400,
    req.signal,
    { failClosed: true }
  );
  if (!quota.ok) {
    return rateLimitedResponse('Daily Workflow Studio limit reached.', quota.retryAfter);
  }

  const body = await readJsonWithLimit(req, 128_000);
  if (!body.ok) {
    return body.reason === 'too_large'
      ? payloadTooLargeResponse()
      : NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const parsed = workflowRunRequestSchema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid workflow definition.' }, { status: 400 });
  }

  const result = await executeWorkflow({
    workflow: parsed.data.workflow,
    inputText: parsed.data.inputText,
    idempotencyKey: parsed.data.idempotencyKey,
    resumeRunId: parsed.data.resumeRunId,
    approvalDecision: parsed.data.approvalDecision,
    dryRunNoLlm: parsed.data.dryRunNoLlm,
    requestId: getRequestId(req),
    userId: auth.user.uid,
    signal: req.signal,
  });

  return NextResponse.json(result, {
    status: result.status === 'failed' ? 400 : 200,
    headers: { 'Cache-Control': 'no-store' },
  });
}
