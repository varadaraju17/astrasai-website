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
import { appendWorkspaceAuditLog } from '@/lib/workspace/auditLog';
import { isRoleAtLeast } from '@/lib/workspace/rbac';
import { getWorkspaceForMember } from '@/lib/workspace/store';
import { createMemorySchema } from '@/lib/v4/foundation';
import {
  canUseProjectLink,
  deleteAgentMemory,
  getAgentMemoryById,
  listAgentMemories,
  MemoryPolicyError,
  saveAgentMemory,
} from '@/lib/v4/store';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
  const auth = await requireActiveUser(req);
  if ('response' in auth) return auth.response;

  const url = new URL(req.url);
  const workspaceId = url.searchParams.get('workspaceId')?.trim() || undefined;
  const projectId = url.searchParams.get('projectId')?.trim() || undefined;
  const agentId = url.searchParams.get('agentId')?.trim() || undefined;

  if (workspaceId) {
    const summary = await getWorkspaceForMember(
      workspaceId,
      auth.user.uid,
      auth.user.role === 'admin'
    );
    if (!summary) return NextResponse.json({ error: 'Workspace not found.' }, { status: 404 });
  }

  const limit = await checkRateLimit('v4-mem-read', auth.user.uid, 60, 60, req.signal, {
    failClosed: true,
  });
  if (!limit.ok) return rateLimitedResponse('Too many memory requests.', limit.retryAfter);

  if (!(await canUseProjectLink({ workspaceId, projectId, userId: auth.user.uid }))) {
    return NextResponse.json({ error: 'Project not found.' }, { status: 404 });
  }
  const memories = await listAgentMemories({
    ownerUid: auth.user.uid,
    workspaceId,
    projectId,
    agentId,
  });
  return NextResponse.json({ memories }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
  const auth = await requireActiveUser(req);
  if ('response' in auth) return auth.response;

  const limit = await checkRateLimit('v4-mem-write', auth.user.uid, 30, 60, req.signal, {
    failClosed: true,
  });
  if (!limit.ok) return rateLimitedResponse('Too many memory updates.', limit.retryAfter);

  const body = await readJsonWithLimit(req, 4096);
  if (!body.ok) {
    return body.reason === 'too_large'
      ? payloadTooLargeResponse()
      : NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }
  const parsed = createMemorySchema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Explicit consent (consent: true) and a valid fact (4-500 chars) are required.' },
      { status: 400 }
    );
  }

  let derivedOrgId: string | undefined;
  if (parsed.data.workspaceId) {
    const summary = await getWorkspaceForMember(
      parsed.data.workspaceId,
      auth.user.uid,
      auth.user.role === 'admin'
    );
    if (!summary) return NextResponse.json({ error: 'Workspace not found.' }, { status: 404 });
    if (!isRoleAtLeast(summary.role, 'editor')) {
      return NextResponse.json(
        { error: 'Viewers cannot modify workspace memories.' },
        { status: 403 }
      );
    }
    derivedOrgId = summary.workspace.orgId;
  } else if (parsed.data.scope === 'workspace' || parsed.data.scope === 'project') {
    return NextResponse.json(
      { error: 'workspaceId is required for workspace/project memory scopes.' },
      { status: 400 }
    );
  }

  try {
    if (parsed.data.scope === 'project' && !parsed.data.projectId) {
      return NextResponse.json({ error: 'Project memory requires a project.' }, { status: 400 });
    }
    if (
      !(await canUseProjectLink({
        workspaceId: parsed.data.workspaceId,
        projectId: parsed.data.projectId,
        userId: auth.user.uid,
      }))
    ) {
      return NextResponse.json({ error: 'Project not found.' }, { status: 404 });
    }
    const memory = await saveAgentMemory({
      scope: parsed.data.scope,
      ownerUid: auth.user.uid,
      workspaceId: parsed.data.workspaceId,
      orgId: derivedOrgId,
      projectId: parsed.data.projectId,
      agentId: parsed.data.agentId,
      fact: parsed.data.fact,
      sourceRef: parsed.data.sourceRef,
      ttlDays: parsed.data.ttlDays,
    });
    if (parsed.data.workspaceId && derivedOrgId) {
      await appendWorkspaceAuditLog({
        orgId: derivedOrgId,
        workspaceId: parsed.data.workspaceId,
        actorUid: auth.user.uid,
        actorEmail: auth.user.email || '',
        action: 'memory.saved',
        target: memory.id,
        details: `Consented ${memory.scope} memory saved.`,
      });
    }
    return NextResponse.json({ memory }, { status: 201, headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    if (err instanceof MemoryPolicyError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    return NextResponse.json({ error: 'Unable to save memory.' }, { status: 503 });
  }
}

export async function DELETE(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
  const auth = await requireActiveUser(req);
  if ('response' in auth) return auth.response;

  const id = new URL(req.url).searchParams.get('id')?.trim() || '';
  if (!id || id.length > 80) {
    return NextResponse.json({ error: 'Missing memory id.' }, { status: 400 });
  }
  const existing = await getAgentMemoryById(id);
  if (!existing) return NextResponse.json({ error: 'Memory not found.' }, { status: 404 });

  if (existing.workspaceId) {
    const summary = await getWorkspaceForMember(
      existing.workspaceId,
      auth.user.uid,
      auth.user.role === 'admin'
    );
    if (
      !summary ||
      !(await canUseProjectLink({
        workspaceId: existing.workspaceId,
        projectId: existing.projectId,
        userId: auth.user.uid,
      }))
    ) {
      return NextResponse.json({ error: 'Memory not found.' }, { status: 404 });
    }
    const canDelete =
      isRoleAtLeast(summary.role, 'admin') ||
      (isRoleAtLeast(summary.role, 'editor') && existing.ownerUid === auth.user.uid);
    if (!canDelete) {
      return NextResponse.json({ error: 'Insufficient role to delete memory.' }, { status: 403 });
    }
  } else if (existing.ownerUid !== auth.user.uid && auth.user.role !== 'admin') {
    return NextResponse.json({ error: 'Memory not found.' }, { status: 404 });
  }

  await deleteAgentMemory(id);
  return NextResponse.json({ deleted: true }, { headers: { 'Cache-Control': 'no-store' } });
}
