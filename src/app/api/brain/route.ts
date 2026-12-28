import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireActiveUser } from '@/lib/auth/authorize';
import { runOrchestratedTask } from '@/lib/agent/orchestrator/engine';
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
import { classifyBrainIntent } from '@/lib/v4/brain';
import { isRoleAtLeast } from '@/lib/workspace/rbac';
import { getWorkspaceForMember } from '@/lib/workspace/store';

export const runtime = 'nodejs';
export const maxDuration = 30;

const brainRequestSchema = z.object({
  goal: z.string().trim().min(3).max(4_000),
  workspaceId: z.string().trim().min(1).max(80).optional(),
  execute: z.boolean().default(false),
  suppliedText: z.string().max(40_000).optional(),
  suppliedUrl: z.string().url().max(500).optional(),
  suppliedCsv: z.string().max(60_000).optional(),
});

export async function POST(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
  const auth = await requireActiveUser(req);
  if ('response' in auth) return auth.response;

  const isAdmin = auth.user.role === 'admin';
  try {
    const settings = await getSystemSettings();
    if (!isFeatureEnabled(settings, 'agent_studio') && !isAdmin) {
      return NextResponse.json(
        { error: 'Astras Brain is currently disabled behind a feature flag.' },
        { status: 503 }
      );
    }
  } catch {
    return NextResponse.json({ error: 'Platform settings unavailable.' }, { status: 503 });
  }

  const body = await readJsonWithLimit(req, 160_000);
  if (!body.ok) {
    return body.reason === 'too_large'
      ? payloadTooLargeResponse()
      : NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const parsed = brainRequestSchema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid Brain request.' }, { status: 400 });
  }

  let forceConfidential = false;
  if (parsed.data.workspaceId) {
    const summary = await getWorkspaceForMember(parsed.data.workspaceId, auth.user.uid, isAdmin);
    if (!summary) {
      return NextResponse.json({ error: 'Workspace not found.' }, { status: 404 });
    }
    if (!isRoleAtLeast(summary.role, parsed.data.execute ? 'editor' : 'viewer')) {
      return NextResponse.json(
        { error: 'Insufficient workspace role for this Brain operation.' },
        { status: 403 }
      );
    }
    forceConfidential = summary.workspace.quota.confidentialOnly;
  }

  const plan = classifyBrainIntent(parsed.data.goal, {
    hasUrl: Boolean(parsed.data.suppliedUrl),
    hasCsv: Boolean(parsed.data.suppliedCsv),
    hasText: Boolean(parsed.data.suppliedText),
  });

  if (!parsed.data.execute || plan.needsClarification) {
    return NextResponse.json(
      {
        mode: 'plan',
        plan,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const dailyLimit = isAdmin ? 100 : auth.user.plan === 'pro' ? 30 : 10;
  const quota = await checkRateLimit(
    `brain-day:${getUtcDayBucket()}`,
    auth.user.uid,
    dailyLimit,
    86_400,
    req.signal,
    { failClosed: true }
  );
  if (!quota.ok) {
    return rateLimitedResponse('Daily Brain execution limit reached.', quota.retryAfter);
  }

  const result = await runOrchestratedTask({
    requestId: getRequestId(req),
    userId: auth.user.uid,
    workspaceId: parsed.data.workspaceId,
    task: parsed.data.goal,
    agent: {
      name: plan.selectedTemplate.name,
      instructions: plan.selectedTemplate.instructions,
      tier: plan.selectedTemplate.defaultTier,
      allowedTools: plan.recommendedTools,
      maxSteps: plan.selectedTemplate.maxSteps,
      tokenBudget: plan.selectedTemplate.tokenBudget,
      requiresApprovalForActions: plan.selectedTemplate.requiresApprovalForActions,
      confidentialOnly: plan.selectedTemplate.confidentialOnly || forceConfidential,
    },
    suppliedText: parsed.data.suppliedText,
    suppliedUrl: parsed.data.suppliedUrl,
    suppliedCsv: parsed.data.suppliedCsv,
    signal: req.signal,
  });

  return NextResponse.json(
    {
      mode: 'executed',
      plan,
      result,
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
