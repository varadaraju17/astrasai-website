import { NextResponse } from 'next/server';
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
  getWorkflowRunById,
  listWorkflowRuns,
  updateWorkflowRunStatus,
  workflowRunPatchSchema,
} from '@/lib/v4/workflowStore';
import { appendWorkspaceAuditLog } from '@/lib/workspace/auditLog';
import { isRoleAtLeast } from '@/lib/workspace/rbac';
import { getWorkspaceForMember } from '@/lib/workspace/store';

export const runtime = 'nodejs';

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
    void appendWorkspaceAuditLog({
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
