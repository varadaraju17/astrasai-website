import { NextResponse } from 'next/server';
import { requireActiveUser } from '@/lib/auth/authorize';
import {
  forbiddenOriginResponse,
  isAllowedOrigin,
  payloadTooLargeResponse,
  rateLimitedResponse,
  readJsonWithLimit,
} from '@/lib/security/http';
import { checkRateLimit } from '@/lib/security/rateLimit';
import {
  WORKFLOW_TEMPLATES,
  createWorkflowDef,
  isQstashConfigured,
  listWorkflowDefs,
  planParallelWorkflowBatches,
  workflowDefInputSchema,
} from '@/lib/v4/workflowStore';
import { validateWorkflowGraph } from '@/lib/workflows/validator';
import { appendWorkspaceAuditLog } from '@/lib/workspace/auditLog';
import { isRoleAtLeast } from '@/lib/workspace/rbac';
import { getWorkspaceForMember } from '@/lib/workspace/store';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
  const auth = await requireActiveUser(req);
  if ('response' in auth) return auth.response;

  const limit = await checkRateLimit('v4-wf-defs-read', auth.user.uid, 60, 60, req.signal, {
    failClosed: true,
  });
  if (!limit.ok)
    return rateLimitedResponse('Too many workflow definition requests.', limit.retryAfter);

  const rawWorkspaceId = new URL(req.url).searchParams.get('workspaceId')?.trim() || undefined;
  if (rawWorkspaceId && rawWorkspaceId.length > 80) {
    return NextResponse.json({ error: 'Invalid workspaceId.' }, { status: 400 });
  }

  if (rawWorkspaceId) {
    const summary = await getWorkspaceForMember(
      rawWorkspaceId,
      auth.user.uid,
      auth.user.role === 'admin'
    );
    if (!summary) {
      return NextResponse.json({ error: 'Workspace not found.' }, { status: 404 });
    }
  }

  const defs = await listWorkflowDefs({
    ownerUid: auth.user.uid,
    workspaceId: rawWorkspaceId,
  });

  return NextResponse.json(
    {
      templates: WORKFLOW_TEMPLATES,
      defs,
      qstashConfigured: isQstashConfigured(),
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function POST(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
  const auth = await requireActiveUser(req);
  if ('response' in auth) return auth.response;

  const limit = await checkRateLimit('v4-wf-defs-write', auth.user.uid, 30, 60, req.signal, {
    failClosed: true,
  });
  if (!limit.ok)
    return rateLimitedResponse('Too many workflow definition mutations.', limit.retryAfter);

  const body = await readJsonWithLimit(req, 128_000);
  if (!body.ok) {
    return body.reason === 'too_large'
      ? payloadTooLargeResponse()
      : NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const parsed = workflowDefInputSchema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid workflow definition payload.' }, { status: 400 });
  }

  const workspaceId = parsed.data.workspaceId;
  let orgId: string | null = null;
  if (workspaceId) {
    const summary = await getWorkspaceForMember(
      workspaceId,
      auth.user.uid,
      auth.user.role === 'admin'
    );
    if (!summary) {
      return NextResponse.json({ error: 'Workspace not found.' }, { status: 404 });
    }
    if (!isRoleAtLeast(summary.role, 'editor')) {
      return NextResponse.json(
        { error: 'Workspace viewers cannot create workflow definitions.' },
        { status: 403 }
      );
    }
    orgId = summary.workspace.orgId;
  }

  const graphCheck = validateWorkflowGraph({
    id: 'candidate',
    name: parsed.data.name,
    version: parsed.data.version,
    description: parsed.data.description,
    nodes: parsed.data.nodes,
    edges: parsed.data.edges,
  });
  if (!graphCheck.valid) {
    return NextResponse.json(
      { error: graphCheck.errors[0] || 'Invalid workflow graph.' },
      { status: 400 }
    );
  }

  const batchPlan = planParallelWorkflowBatches(parsed.data);
  if (!batchPlan.valid) {
    return NextResponse.json(
      { error: batchPlan.errors[0] || 'Workflow graph contains a cycle.' },
      { status: 400 }
    );
  }

  try {
    const def = await createWorkflowDef({
      ownerUid: auth.user.uid,
      workspaceId,
      input: parsed.data,
    });
    if (workspaceId && orgId) {
      await appendWorkspaceAuditLog({
        orgId,
        workspaceId,
        actorUid: auth.user.uid,
        actorEmail: auth.user.email || '',
        action: 'workflow_def.created',
        target: def.id,
        details: `Workflow "${def.name}" created (${def.triggerType}).`,
      });
    }
    return NextResponse.json(
      { def, batches: batchPlan.batches },
      { status: 201, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unable to save workflow definition.' },
      { status: 400 }
    );
  }
}
