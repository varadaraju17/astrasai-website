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
import { createProjectSchema } from '@/lib/v4/foundation';
import { createProject, deleteProject, getProjectById, listProjects } from '@/lib/v4/store';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
  const auth = await requireActiveUser(req);
  if ('response' in auth) return auth.response;

  const workspaceId = new URL(req.url).searchParams.get('workspaceId')?.trim() || '';
  if (!workspaceId || workspaceId.length > 80) {
    return NextResponse.json({ error: 'Provide a valid workspaceId.' }, { status: 400 });
  }

  const limit = await checkRateLimit('v4-proj-read', auth.user.uid, 60, 60, req.signal, {
    failClosed: true,
  });
  if (!limit.ok) return rateLimitedResponse('Too many project requests.', limit.retryAfter);

  const summary = await getWorkspaceForMember(
    workspaceId,
    auth.user.uid,
    auth.user.role === 'admin'
  );
  if (!summary) {
    return NextResponse.json({ error: 'Workspace not found.' }, { status: 404 });
  }

  try {
    const projects = await listProjects(workspaceId, auth.user.uid);
    return NextResponse.json({ projects }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'Unable to load projects.' }, { status: 503 });
  }
}

export async function POST(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
  const auth = await requireActiveUser(req);
  if ('response' in auth) return auth.response;

  const limit = await checkRateLimit('v4-proj-write', auth.user.uid, 30, 60, req.signal, {
    failClosed: true,
  });
  if (!limit.ok) return rateLimitedResponse('Too many project updates.', limit.retryAfter);

  const body = await readJsonWithLimit(req, 4096);
  if (!body.ok) {
    return body.reason === 'too_large'
      ? payloadTooLargeResponse()
      : NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }
  const parsed = createProjectSchema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Provide valid project details.' }, { status: 400 });
  }

  const summary = await getWorkspaceForMember(
    parsed.data.workspaceId,
    auth.user.uid,
    auth.user.role === 'admin'
  );
  if (!summary) {
    return NextResponse.json({ error: 'Workspace not found.' }, { status: 404 });
  }
  if (!isRoleAtLeast(summary.role, 'editor')) {
    return NextResponse.json({ error: 'Viewers cannot create projects.' }, { status: 403 });
  }

  try {
    const project = await createProject({
      orgId: summary.workspace.orgId,
      workspaceId: parsed.data.workspaceId,
      name: parsed.data.name,
      description: parsed.data.description,
      visibility: parsed.data.visibility,
      createdBy: auth.user.uid,
    });
    await appendWorkspaceAuditLog({
      orgId: summary.workspace.orgId,
      workspaceId: parsed.data.workspaceId,
      actorUid: auth.user.uid,
      actorEmail: auth.user.email || '',
      action: 'project.created',
      target: project.id,
      details: `Project "${project.name}" created (${project.visibility}).`,
    });
    return NextResponse.json(
      { project },
      { status: 201, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch {
    return NextResponse.json({ error: 'Unable to create project.' }, { status: 503 });
  }
}

export async function DELETE(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
  const auth = await requireActiveUser(req);
  if ('response' in auth) return auth.response;

  const id = new URL(req.url).searchParams.get('id')?.trim() || '';
  if (!id || id.length > 80) {
    return NextResponse.json({ error: 'Missing project id.' }, { status: 400 });
  }

  const existing = await getProjectById(id);
  if (!existing) return NextResponse.json({ error: 'Project not found.' }, { status: 404 });

  const summary = await getWorkspaceForMember(
    existing.workspaceId,
    auth.user.uid,
    auth.user.role === 'admin'
  );
  if (!summary) return NextResponse.json({ error: 'Project not found.' }, { status: 404 });

  const canDelete =
    isRoleAtLeast(summary.role, 'admin') ||
    (isRoleAtLeast(summary.role, 'editor') && existing.createdBy === auth.user.uid);
  if (!canDelete) {
    return NextResponse.json({ error: 'Insufficient role to delete project.' }, { status: 403 });
  }

  await deleteProject(id);
  await appendWorkspaceAuditLog({
    orgId: existing.orgId,
    workspaceId: existing.workspaceId,
    actorUid: auth.user.uid,
    actorEmail: auth.user.email || '',
    action: 'project.deleted',
    target: id,
    details: `Project "${existing.name}" deleted.`,
  });
  return NextResponse.json({ deleted: true }, { headers: { 'Cache-Control': 'no-store' } });
}
