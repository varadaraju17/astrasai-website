import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireActiveUser } from '@/lib/auth/authorize';
import {
  readPersistedOrchestratorMode,
  runOrchestratedTask,
} from '@/lib/agent/orchestrator/engine';
import { runOrchestratedReactTask } from '@/lib/agent/orchestrator/reactMode';
import { agentConfigSchema } from '@/lib/agent/orchestrator/types';
import { getAdminDb, isFirebaseAdminConfigured } from '@/lib/firebase/admin';
import {
  finalizeWorkflowRunRecord,
  getWorkflowRunById,
  type WorkflowRunStatus,
} from '@/lib/v4/workflowStore';
import { executeWorkflow } from '@/lib/workflows/engine';
import { workflowDefinitionSchema } from '@/lib/workflows/types';
import {
  forbiddenOriginResponse,
  getRequestId,
  isAllowedOrigin,
  payloadTooLargeResponse,
  rateLimitedResponse,
  readJsonWithLimit,
} from '@/lib/security/http';
import { checkRateLimit } from '@/lib/security/rateLimit';
import { getSystemSettings, isFeatureEnabled } from '@/lib/system/settings';
import { isRoleAtLeast } from '@/lib/workspace/rbac';
import { getWorkspaceForMember } from '@/lib/workspace/store';

const approvalDecisionSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('workflow'),
    decision: z.enum(['approved', 'rejected']),
    workspaceId: z.string().trim().min(1).max(80).optional(),
    workflow: workflowDefinitionSchema,
    checkpointNodeId: z.string().trim().min(1).max(80).optional(),
    dryRunNoLlm: z.boolean().optional().default(true),
  }),
  z.object({
    kind: z.literal('orchestrator'),
    mode: z.enum(['pipeline', 'react']).optional(),
    decision: z.enum(['approved', 'rejected']),
    workspaceId: z.string().trim().min(1).max(80).optional(),
    task: z.string().trim().min(3).max(4_000),
    agent: agentConfigSchema,
  }),
]);

/**
 * Dedicated authorized HITL approval decision endpoint (F-03 delta).
 * Validates workspace reviewer rank when workspace-scoped, enforces server-side
 * `confidentialOnly` policy, and resumes from the persisted checkpoint.
 */
export async function POST(req: Request, context: { params: Promise<{ runId: string }> }) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
  const auth = await requireActiveUser(req);
  if ('response' in auth) return auth.response;
  const { runId } = await context.params;
  if (!z.string().uuid().safeParse(runId).success) {
    return NextResponse.json({ error: 'Invalid approval runId.' }, { status: 400 });
  }

  const limit = await checkRateLimit('approval-decision', auth.user.uid, 30, 60, req.signal, {
    failClosed: true,
  });
  if (!limit.ok) {
    return rateLimitedResponse('Too many approval requests. Please slow down.', limit.retryAfter);
  }

  const body = await readJsonWithLimit(req, 128_000);
  if (!body.ok) {
    return body.reason === 'too_large'
      ? payloadTooLargeResponse()
      : NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const parsed = approvalDecisionSchema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid approval decision payload.' }, { status: 400 });
  }

  if (isFirebaseAdminConfigured()) {
    const isAdmin = auth.user.role === 'admin';
    try {
      const settings = await getSystemSettings();
      const flagId = parsed.data.kind === 'workflow' ? 'workflow_studio' : 'agent_studio';
      if (!isFeatureEnabled(settings, flagId) && !isAdmin) {
        return NextResponse.json(
          {
            error: `${flagId === 'workflow_studio' ? 'Workflow Studio' : 'Agent Studio'} is currently disabled behind a feature flag.`,
          },
          { status: 503 }
        );
      }
    } catch {
      return NextResponse.json({ error: 'Platform settings unavailable.' }, { status: 503 });
    }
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
    if (!isRoleAtLeast(summary.role, 'admin')) {
      return NextResponse.json(
        { error: 'Admin or owner role required to approve gated actions.' },
        { status: 403 }
      );
    }
    forceConfidential = summary.workspace.quota.confidentialOnly;
  } else if (auth.user.role !== 'admin') {
    return NextResponse.json(
      { error: 'Platform admin role required to approve personal gated actions.' },
      { status: 403 }
    );
  }

  if (parsed.data.kind === 'workflow') {
    const db = getAdminDb();
    let existingRun: Awaited<ReturnType<typeof getWorkflowRunById>> = null;
    if (db) {
      try {
        existingRun = await getWorkflowRunById(runId);
      } catch {
        return NextResponse.json(
          { error: 'Unable to verify persisted workflow run state.' },
          { status: 503 }
        );
      }
      if (existingRun) {
        if ((existingRun.workspaceId ?? null) !== (parsed.data.workspaceId ?? null)) {
          return NextResponse.json({ error: 'Workflow run not found.' }, { status: 404 });
        }
        if (existingRun.status === 'cancelled') {
          return NextResponse.json(
            { error: 'Cannot decide approval on a cancelled workflow run.' },
            { status: 409 }
          );
        }
      }
    }

    const result = await executeWorkflow({
      workflow: parsed.data.workflow,
      inputText: '',
      workspaceId: parsed.data.workspaceId,
      forceConfidential,
      resumeRunId: runId,
      approvalDecision: parsed.data.decision,
      expectedCheckpointNodeId: parsed.data.checkpointNodeId,
      dryRunNoLlm: parsed.data.dryRunNoLlm,
      requestId: getRequestId(req),
      userId: auth.user.uid,
      signal: req.signal,
    });
    if (
      result.status !== 'failed' ||
      (parsed.data.decision === 'rejected' && !result.failureReason)
    ) {
      if (db && existingRun) {
        const completedNodeIds = result.nodeLogs
          .filter((n) => n.status === 'ok')
          .map((n) => n.nodeId);
        const nextStatus: WorkflowRunStatus =
          result.status === 'awaiting_approval'
            ? 'awaiting_approval'
            : result.status === 'completed'
              ? 'completed'
              : 'failed';
        try {
          const persisted = await finalizeWorkflowRunRecord({
            runId,
            status: nextStatus,
            completedNodeIds,
            currentStep: completedNodeIds.length,
            cronRecoverable: false,
            checkpointPatch: {
              engineRunId: result.runId,
              checkpointNodeId: result.checkpointNodeId ?? null,
              approvalDecision: parsed.data.decision,
              approvedBy: auth.user.uid,
              leaseToken: null,
              leaseExpiresAt: null,
              leaseExpiresAtMs: null,
              nextRetryAfterMs: null,
            },
          });
          if (!persisted.ok && persisted.reason === 'cancelled') {
            return NextResponse.json(
              { error: 'Run was cancelled concurrently; decision not applied.' },
              { status: 409 }
            );
          }
          if (!persisted.ok && persisted.reason === 'unavailable') {
            return NextResponse.json(
              {
                error:
                  'Decision recorded by engine, but durable run persistence is unavailable. Retry to reconcile without repeating the action.',
                reconciliationRequired: true,
                runId,
                status: nextStatus,
              },
              { status: 503, headers: { 'Cache-Control': 'no-store' } }
            );
          }
        } catch {
          return NextResponse.json(
            {
              error:
                'Decision recorded by engine, but durable run persistence failed. Retry to reconcile without repeating the action.',
              reconciliationRequired: true,
              runId,
              status: nextStatus,
              engineRunId: result.runId,
            },
            { status: 503, headers: { 'Cache-Control': 'no-store' } }
          );
        }
      }
    }
    const status =
      result.status !== 'failed'
        ? 200
        : result.failureReason === 'not_found'
          ? 404
          : result.failureReason === 'unavailable'
            ? 503
            : 409;
    return NextResponse.json(result, {
      status,
      headers: { 'Cache-Control': 'no-store' },
    });
  }

  const resolvedMode =
    parsed.data.mode ??
    (await readPersistedOrchestratorMode(auth.user.uid, parsed.data.workspaceId, runId)) ??
    'pipeline';
  const runner = resolvedMode === 'react' ? runOrchestratedReactTask : runOrchestratedTask;
  const result = await runner({
    requestId: getRequestId(req),
    userId: auth.user.uid,
    workspaceId: parsed.data.workspaceId,
    task: parsed.data.task,
    agent: {
      ...parsed.data.agent,
      confidentialOnly: parsed.data.agent.confidentialOnly || forceConfidential,
    },
    resumeRunId: runId,
    approvalDecision: parsed.data.decision,
    signal: req.signal,
  });
  const status =
    result.status !== 'failed'
      ? 200
      : /temporarily unavailable/i.test(result.answer)
        ? 503
        : /no matching pending approval checkpoint/i.test(result.answer)
          ? 404
          : 409;
  return NextResponse.json(result, {
    status,
    headers: { 'Cache-Control': 'no-store' },
  });
}
