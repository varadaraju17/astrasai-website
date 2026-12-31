import { NextResponse } from 'next/server';
import { requireActiveUser } from '@/lib/auth/authorize';
import { runOrchestratedTask } from '@/lib/agent/orchestrator/engine';
import { runOrchestratedReactTask } from '@/lib/agent/orchestrator/reactMode';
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
import { isRoleAtLeast } from '@/lib/workspace/rbac';
import { getWorkspaceForMember } from '@/lib/workspace/store';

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
  if (parsed.data.approvalDecision) {
    return NextResponse.json(
      { error: 'Submit approval decisions via POST /api/approvals/[runId]/decision.' },
      { status: 400 }
    );
  }

  let forceConfidential = false;
  if (parsed.data.workspaceId) {
    const summary = await getWorkspaceForMember(
      parsed.data.workspaceId,
      auth.user.uid,
      auth.user.role === 'admin'
    );
    if (!summary) {
      return NextResponse.json({ error: 'Workspace not found.' }, { status: 404 });
    }
    if (!isRoleAtLeast(summary.role, 'editor')) {
      return NextResponse.json(
        { error: 'Workspace viewers cannot execute orchestrated agents.' },
        { status: 403 }
      );
    }
    forceConfidential = summary.workspace.quota.confidentialOnly;
  }

  const runner = parsed.data.mode === 'react' ? runOrchestratedReactTask : runOrchestratedTask;
  const result = await runner({
    requestId: getRequestId(req),
    userId: auth.user.uid,
    workspaceId: parsed.data.workspaceId,
    task: parsed.data.task,
    agent: {
      ...parsed.data.agent,
      confidentialOnly: parsed.data.agent.confidentialOnly || forceConfidential,
    },
    suppliedText: parsed.data.suppliedText,
    suppliedHtml: parsed.data.suppliedHtml,
    suppliedUrl: parsed.data.suppliedUrl,
    suppliedCsv: parsed.data.suppliedCsv,
    signal: req.signal,
  });

  // Index standalone orchestrator runs into the unified Activity Center feed (best-effort).
  try {
    const { createWorkflowRun } = await import('@/lib/v4/workflowStore');
    const slug = parsed.data.agent.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48);
    const mappedStatus =
      result.status === 'completed' ||
      result.status === 'awaiting_approval' ||
      result.status === 'cancelled' ||
      result.status === 'failed'
        ? result.status
        : 'failed';
    await createWorkflowRun({
      workflowId: `agent-${slug || 'custom'}`,
      ownerUid: auth.user.uid,
      workspaceId: parsed.data.workspaceId,
      status: mappedStatus,
      completedNodeIds: result.steps.map((s) => `${s.role}-${s.step}`),
      currentStep: result.steps.length,
      checkpointState: {
        kind: 'agent',
        agentName: parsed.data.agent.name,
        mode: parsed.data.mode,
        orchestratorRunId: result.runId,
        originalStatus: result.status,
        provider: result.provider,
        modelId: result.modelId,
        totalTokensUsed: result.totalTokensUsed,
        actualCostUsd: 0,
      },
    });
  } catch {
    // Never fail an agent execution solely because activity indexing is unavailable.
  }

  const httpStatus = result.status === 'failed' ? 503 : 200;
  return NextResponse.json(result, {
    status: httpStatus,
    headers: { 'Cache-Control': 'no-store' },
  });
}
