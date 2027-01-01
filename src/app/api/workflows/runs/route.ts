import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireActiveUser } from '@/lib/auth/authorize';
import { isFirebaseAdminConfigured } from '@/lib/firebase/admin';
import {
  forbiddenOriginResponse,
  isAllowedOrigin,
  payloadTooLargeResponse,
  rateLimitedResponse,
  readJsonWithLimit,
} from '@/lib/security/http';
import { checkRateLimit } from '@/lib/security/rateLimit';
import {
  createWorkflowRun,
  finalizeWorkflowRunRecord,
  getWorkflowDefById,
  getWorkflowRunById,
  listWorkflowRuns,
  planParallelWorkflowBatches,
  updateWorkflowRunStatus,
  WORKFLOW_TEMPLATES,
  workflowRunPatchSchema,
} from '@/lib/v4/workflowStore';
import { executeWorkflow } from '@/lib/workflows/engine';
import { appendWorkspaceAuditLog } from '@/lib/workspace/auditLog';
import { isRoleAtLeast } from '@/lib/workspace/rbac';
import { getWorkspaceForMember } from '@/lib/workspace/store';
import { getRequestId } from '@/lib/security/http';

export const runtime = 'nodejs';

const startWorkflowRunSchema = z.object({
  workflowId: z.string().trim().min(1).max(80),
  workspaceId: z.string().trim().min(1).max(80).optional(),
  inputText: z.string().max(16_000).optional().default(''),
  idempotencyKey: z.string().trim().min(4).max(100).optional(),
  execute: z.boolean().optional().default(true),
  dryRunNoLlm: z.boolean().optional().default(true),
});

export async function GET(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
  const auth = await requireActiveUser(req);
  if ('response' in auth) return auth.response;

  const limit = await checkRateLimit('v4-wf-runs-read', auth.user.uid, 60, 60, req.signal, {
    failClosed: true,
  });
  if (!limit.ok) return rateLimitedResponse('Too many workflow run requests.', limit.retryAfter);

  const url = new URL(req.url);
  const workspaceId = url.searchParams.get('workspaceId')?.trim() || undefined;
  const workflowId = url.searchParams.get('workflowId')?.trim() || undefined;

  if ((workspaceId && workspaceId.length > 80) || (workflowId && workflowId.length > 80)) {
    return NextResponse.json({ error: 'Invalid query parameter.' }, { status: 400 });
  }

  if (workspaceId) {
    const summary = await getWorkspaceForMember(
      workspaceId,
      auth.user.uid,
      auth.user.role === 'admin'
    );
    if (!summary) {
      return NextResponse.json({ error: 'Workspace not found.' }, { status: 404 });
    }
  }

  const runs = await listWorkflowRuns({
    ownerUid: auth.user.uid,
    workspaceId,
    workflowId,
  });
  return NextResponse.json({ runs }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
  const auth = await requireActiveUser(req);
  if ('response' in auth) return auth.response;

  const limit = await checkRateLimit('v4-wf-runs-write', auth.user.uid, 30, 60, req.signal, {
    failClosed: true,
  });
  if (!limit.ok) return rateLimitedResponse('Too many workflow run requests.', limit.retryAfter);

  const body = await readJsonWithLimit(req, 16_384);
  if (!body.ok) {
    return body.reason === 'too_large'
      ? payloadTooLargeResponse()
      : NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const parsed = startWorkflowRunSchema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid workflow run request.' }, { status: 400 });
  }

  const isAdmin = auth.user.role === 'admin';
  let resolvedWorkspaceId = parsed.data.workspaceId;
  let orgId: string | null = null;

  if (resolvedWorkspaceId) {
    const summary = await getWorkspaceForMember(resolvedWorkspaceId, auth.user.uid, isAdmin);
    if (!summary) {
      return NextResponse.json({ error: 'Workspace not found.' }, { status: 404 });
    }
    if (!isRoleAtLeast(summary.role, 'editor')) {
      return NextResponse.json(
        { error: 'Workspace viewers cannot start workflow runs.' },
        { status: 403 }
      );
    }
    orgId = summary.workspace.orgId;
  }

  const template = WORKFLOW_TEMPLATES.find((tpl) => tpl.id === parsed.data.workflowId) ?? null;
  const def = template ?? (await getWorkflowDefById(parsed.data.workflowId));
  if (!def) {
    return NextResponse.json({ error: 'Workflow definition not found.' }, { status: 404 });
  }

  // Enforce ownership / workspace tenant boundary for saved definitions
  if (!template) {
    if (def.workspaceId) {
      if (resolvedWorkspaceId && resolvedWorkspaceId !== def.workspaceId) {
        return NextResponse.json({ error: 'Workflow definition not found.' }, { status: 404 });
      }
      const summary = await getWorkspaceForMember(def.workspaceId, auth.user.uid, isAdmin);
      if (!summary) {
        return NextResponse.json({ error: 'Workflow definition not found.' }, { status: 404 });
      }
      if (!isRoleAtLeast(summary.role, 'editor')) {
        return NextResponse.json(
          { error: 'Workspace viewers cannot start workflow runs.' },
          { status: 403 }
        );
      }
      resolvedWorkspaceId = def.workspaceId;
      orgId = summary.workspace.orgId;
    } else if (def.ownerUid !== auth.user.uid && !isAdmin) {
      return NextResponse.json({ error: 'Workflow definition not found.' }, { status: 404 });
    }
  }

  const plan = planParallelWorkflowBatches({ nodes: def.nodes, edges: def.edges });
  if (!plan.valid) {
    return NextResponse.json(
      { error: 'Workflow definition failed DAG validation.', details: plan.errors },
      { status: 400 }
    );
  }

  let forceConfidential = false;
  if (resolvedWorkspaceId) {
    const summary = await getWorkspaceForMember(resolvedWorkspaceId, auth.user.uid, isAdmin);
    if (summary) {
      forceConfidential = summary.workspace.quota.confidentialOnly;
    }
  }

  const initialRun = await createWorkflowRun({
    workflowId: def.id,
    ownerUid: auth.user.uid,
    workspaceId: resolvedWorkspaceId,
    idempotencyKey: parsed.data.idempotencyKey,
    status: 'queued',
    completedNodeIds: [],
    currentStep: 0,
    checkpointState: {
      waves: plan.batches,
      version: def.version,
      executionMode: parsed.data.dryRunNoLlm ? 'simulation' : 'live',
      simulated: parsed.data.dryRunNoLlm,
    },
  });

  // Only short-circuit when already terminal/gated, or for duplicate enqueue-only requests.
  // Replays of 'queued' / 'running' runs with execute !== false continue into executeWorkflow,
  // which enforces single-execution via its distributed lock + idempotency receipt so interrupted
  // requests and post-execution persistence failures both converge safely.
  const isTerminalOrGated =
    initialRun.status === 'cancelled' ||
    initialRun.status === 'completed' ||
    initialRun.status === 'awaiting_approval' ||
    initialRun.status === 'failed';
  if (isTerminalOrGated || (initialRun.deduplicated && parsed.data.execute === false)) {
    return NextResponse.json(
      { run: initialRun, waves: plan.batches, deduplicated: true },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  let finalRun = initialRun;
  let executionResult: Awaited<ReturnType<typeof executeWorkflow>> | undefined;

  if (parsed.data.execute !== false) {
    executionResult = await executeWorkflow({
      workflow: {
        id: def.id,
        name: def.name,
        description: def.description ?? '',
        version: def.version,
        nodes: def.nodes,
        edges: def.edges,
      },
      inputText: parsed.data.inputText,
      workspaceId: resolvedWorkspaceId,
      userId: auth.user.uid,
      forceConfidential,
      preferredRunId: initialRun.id,
      idempotencyKey: parsed.data.idempotencyKey ?? initialRun.id,
      dryRunNoLlm: parsed.data.dryRunNoLlm,
      requestId: getRequestId(req),
      signal: req.signal,
    });

    // If another live worker currently holds the execution lock, do not overwrite the run as failed.
    if (executionResult.failureReason === 'conflict') {
      return NextResponse.json(
        {
          error: 'A workflow run with this idempotency key is already in progress.',
          run: initialRun,
          waves: plan.batches,
        },
        { status: 409, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const nextStatus =
      executionResult.status === 'awaiting_approval'
        ? 'awaiting_approval'
        : executionResult.status === 'completed'
          ? 'completed'
          : 'failed';
    const completedNodeIds = executionResult.nodeLogs
      .filter((n) => n.status === 'ok')
      .map((n) => n.nodeId);

    let finalized: Awaited<ReturnType<typeof finalizeWorkflowRunRecord>>;
    try {
      finalized = await finalizeWorkflowRunRecord({
        runId: initialRun.id,
        status: nextStatus,
        completedNodeIds,
        currentStep: completedNodeIds.length,
        checkpointPatch: {
          waves: plan.batches,
          version: def.version,
          engineRunId: executionResult.runId,
          checkpointNodeId: executionResult.checkpointNodeId ?? null,
          executionMode: parsed.data.dryRunNoLlm ? 'simulation' : 'live',
          simulated: parsed.data.dryRunNoLlm,
          totalTokensUsed: executionResult.totalTokensUsed ?? 0,
          failureReason: executionResult.failureReason ?? null,
          actualCostUsd: executionResult.actualCostUsd ?? 0,
        },
      });
    } catch {
      return NextResponse.json(
        {
          error:
            'Workflow executed, but durable run persistence failed. Retry with the same idempotencyKey to reconcile.',
          reconciliationRequired: true,
          runId: initialRun.id,
          execution: executionResult,
        },
        { status: 503, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    if (finalized.ok) {
      finalRun = finalized.run;
    } else if (finalized.reason === 'cancelled' && finalized.run) {
      finalRun = finalized.run;
    } else if (finalized.reason === 'unavailable') {
      // Non-Firestore / mocked unit-test path keeps the returned run truthful to executionResult
      finalRun = {
        ...initialRun,
        status: nextStatus,
        completedNodeIds,
        currentStep: completedNodeIds.length,
        checkpointState: {
          ...(initialRun.checkpointState ?? {}),
          engineRunId: executionResult.runId,
          checkpointNodeId: executionResult.checkpointNodeId ?? null,
        },
      };
    } else {
      return NextResponse.json(
        {
          error:
            'Workflow executed, but durable run persistence failed. Retry with the same idempotencyKey to reconcile.',
          reconciliationRequired: true,
          runId: initialRun.id,
          execution: executionResult,
        },
        { status: 503, headers: { 'Cache-Control': 'no-store' } }
      );
    }
  }

  if (resolvedWorkspaceId && orgId) {
    await appendWorkspaceAuditLog({
      orgId,
      workspaceId: resolvedWorkspaceId,
      actorUid: auth.user.uid,
      actorEmail: auth.user.email || '',
      action: 'workflow.run.started',
      target: finalRun.id,
      details: `Workflow run ${finalRun.status} for ${def.id} (v${def.version}).`,
    });
  }

  const isReconciled = Boolean(initialRun.deduplicated);
  return NextResponse.json(
    {
      run: finalRun,
      waves: plan.batches,
      ...(isReconciled ? { deduplicated: true, reconciled: true } : {}),
      ...(executionResult ? { execution: executionResult } : {}),
    },
    { status: isReconciled ? 200 : 201, headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function PATCH(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
  const auth = await requireActiveUser(req);
  if ('response' in auth) return auth.response;

  const limit = await checkRateLimit('v4-wf-runs-write', auth.user.uid, 30, 60, req.signal, {
    failClosed: true,
  });
  if (!limit.ok) return rateLimitedResponse('Too many workflow run updates.', limit.retryAfter);

  const body = await readJsonWithLimit(req, 32_768);
  if (!body.ok) {
    return body.reason === 'too_large'
      ? payloadTooLargeResponse()
      : NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const parsed = workflowRunPatchSchema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid workflow run update payload.' }, { status: 400 });
  }

  if (!isFirebaseAdminConfigured()) {
    return NextResponse.json({ error: 'Database not configured.' }, { status: 503 });
  }

  const existing = await getWorkflowRunById(parsed.data.runId);
  if (!existing) {
    return NextResponse.json({ error: 'Workflow run not found.' }, { status: 404 });
  }

  let orgId: string | null = null;
  if (existing.workspaceId) {
    if (parsed.data.workspaceId && parsed.data.workspaceId !== existing.workspaceId) {
      return NextResponse.json({ error: 'Workflow run not found.' }, { status: 404 });
    }
    const summary = await getWorkspaceForMember(
      existing.workspaceId,
      auth.user.uid,
      auth.user.role === 'admin'
    );
    if (!summary) {
      return NextResponse.json({ error: 'Workflow run not found.' }, { status: 404 });
    }
    if (!isRoleAtLeast(summary.role, 'editor')) {
      return NextResponse.json(
        { error: 'Workspace viewers cannot modify workflow runs.' },
        { status: 403 }
      );
    }
    orgId = summary.workspace.orgId;
  } else {
    if (parsed.data.workspaceId) {
      return NextResponse.json({ error: 'Workflow run not found.' }, { status: 404 });
    }
    if (existing.ownerUid !== auth.user.uid && auth.user.role !== 'admin') {
      return NextResponse.json(
        { error: 'Only the workflow run owner can modify this run.' },
        { status: 403 }
      );
    }
  }

  const result = await updateWorkflowRunStatus({
    runId: parsed.data.runId,
    action: parsed.data.action,
    actorUid: auth.user.uid,
    completedNodeIds: parsed.data.completedNodeIds,
    currentStep: parsed.data.currentStep,
    checkpointState: parsed.data.checkpointState,
    reason: parsed.data.reason,
    nextStatus: parsed.data.nextStatus,
  });

  if (!result.ok) {
    const status =
      result.reason === 'unavailable' ? 503 : result.reason === 'not_found' ? 404 : 409;
    const errorMessage =
      result.reason === 'unavailable'
        ? 'Database not configured.'
        : result.reason === 'not_found'
          ? 'Workflow run not found.'
          : 'Workflow run cannot be transitioned from its current state.';
    return NextResponse.json({ error: errorMessage }, { status });
  }

  if (existing.workspaceId && orgId) {
    await appendWorkspaceAuditLog({
      orgId,
      workspaceId: existing.workspaceId,
      actorUid: auth.user.uid,
      actorEmail: auth.user.email || '',
      action: parsed.data.action === 'cancel' ? 'workflow_run.cancelled' : 'workflow_run.resumed',
      target: result.run.id,
      details: `Workflow run transitioned to ${result.run.status}.`,
    });
  }

  return NextResponse.json({ run: result.run }, { headers: { 'Cache-Control': 'no-store' } });
}
