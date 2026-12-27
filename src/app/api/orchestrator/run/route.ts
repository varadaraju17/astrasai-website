import { NextResponse } from 'next/server';
import { requireActiveUser } from '@/lib/auth/authorize';
import { runOrchestratedTask } from '@/lib/agent/orchestrator/engine';
import { orchestratorRunRequestSchema } from '@/lib/agent/orchestrator/types';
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
    if (!isFeatureEnabled(settings, 'agent_studio') && !isAdmin) {
      return NextResponse.json(
        { error: 'Agent Studio is currently disabled behind a feature flag.' },
        { status: 503 }
      );
    }
  } catch {
    return NextResponse.json({ error: 'Platform settings unavailable.' }, { status: 503 });
  }

  const dailyLimit = isAdmin ? 100 : auth.user.plan === 'pro' ? 30 : 10;
  const quota = await checkRateLimit(
    `orch-day:${getUtcDayBucket()}`,
    auth.user.uid,
    dailyLimit,
    86_400,
    req.signal,
    { failClosed: true }
  );
  if (!quota.ok) {
    return rateLimitedResponse('Daily Agent Studio execution limit reached.', quota.retryAfter);
  }

  const body = await readJsonWithLimit(req, 160_000);
  if (!body.ok) {
    return body.reason === 'too_large'
      ? payloadTooLargeResponse()
      : NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const parsed = orchestratorRunRequestSchema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid orchestrator request.' }, { status: 400 });
  }

  const result = await runOrchestratedTask({
    requestId: getRequestId(req),
    userId: auth.user.uid,
    task: parsed.data.task,
    agent: parsed.data.agent,
    suppliedText: parsed.data.suppliedText,
    suppliedHtml: parsed.data.suppliedHtml,
    suppliedUrl: parsed.data.suppliedUrl,
    suppliedCsv: parsed.data.suppliedCsv,
    resumeRunId: parsed.data.resumeRunId,
    approvalDecision: parsed.data.approvalDecision,
    signal: req.signal,
  });

  const httpStatus = result.status === 'failed' ? 503 : 200;
  return NextResponse.json(result, {
    status: httpStatus,
    headers: { 'Cache-Control': 'no-store' },
  });
}
