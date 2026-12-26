import { NextResponse } from 'next/server';
import { requireActiveUser } from '@/lib/auth/authorize';
import {
  forbiddenOriginResponse,
  isAllowedOrigin,
  payloadTooLargeResponse,
  readJsonWithLimit,
} from '@/lib/security/http';
import { canAssignWorkspaceRole, hasWorkspacePermission } from '@/lib/workspace/rbac';
import {
  getWorkspaceForMember,
  listWorkspaceMembers,
  removeWorkspaceMember,
  upsertWorkspaceMember,
} from '@/lib/workspace/store';
import { removeMemberSchema, upsertMemberSchema } from '@/lib/workspace/types';

export async function GET(req: Request, context: { params: Promise<{ workspaceId: string }> }) {
  const auth = await requireActiveUser(req);
  if ('response' in auth) return auth.response;
  const { workspaceId } = await context.params;

  try {
    const summary = await getWorkspaceForMember(
      workspaceId,
      auth.user.uid,
      auth.user.role === 'admin'
    );
    if (!summary) {
      return NextResponse.json({ error: 'Workspace not found.' }, { status: 404 });
    }
    if (!hasWorkspacePermission(summary.role, 'members:read')) {
      return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });
    }
    const members = await listWorkspaceMembers(workspaceId);
    return NextResponse.json({ members }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'Unable to load members.' }, { status: 500 });
  }
}

export async function POST(req: Request, context: { params: Promise<{ workspaceId: string }> }) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
  const auth = await requireActiveUser(req);
  if ('response' in auth) return auth.response;
  const { workspaceId } = await context.params;

  const body = await readJsonWithLimit(req, 4096);
  if (!body.ok) {
    return body.reason === 'too_large'
      ? payloadTooLargeResponse()
      : NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }
  const parsed = upsertMemberSchema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Provide valid member details.' }, { status: 400 });
  }

  try {
    const summary = await getWorkspaceForMember(
      workspaceId,
      auth.user.uid,
      auth.user.role === 'admin'
    );
    if (!summary) {
      return NextResponse.json({ error: 'Workspace not found.' }, { status: 404 });
    }
    if (!canAssignWorkspaceRole(summary.role, parsed.data.role)) {
      return NextResponse.json({ error: 'Insufficient role to assign member.' }, { status: 403 });
    }
    const current = await listWorkspaceMembers(workspaceId);
    const exists = current.some((m) => m.userId === parsed.data.userId);
    if (!exists && current.length >= summary.workspace.quota.maxMembers) {
      return NextResponse.json(
        { error: 'Workspace member limit reached for current plan.' },
        { status: 403 }
      );
    }
    const member = await upsertWorkspaceMember({
      workspace: summary.workspace,
      actorUid: auth.user.uid,
      actorEmail: auth.user.email,
      userId: parsed.data.userId,
      email: parsed.data.email,
      role: parsed.data.role,
    });
    return NextResponse.json({ member }, { status: exists ? 200 : 201 });
  } catch {
    return NextResponse.json({ error: 'Unable to update member.' }, { status: 500 });
  }
}

export async function DELETE(req: Request, context: { params: Promise<{ workspaceId: string }> }) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
  const auth = await requireActiveUser(req);
  if ('response' in auth) return auth.response;
  const { workspaceId } = await context.params;

  const body = await readJsonWithLimit(req, 2048);
  if (!body.ok) {
    return body.reason === 'too_large'
      ? payloadTooLargeResponse()
      : NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }
  const parsed = removeMemberSchema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Provide a valid userId.' }, { status: 400 });
  }

  try {
    const summary = await getWorkspaceForMember(
      workspaceId,
      auth.user.uid,
      auth.user.role === 'admin'
    );
    if (!summary) {
      return NextResponse.json({ error: 'Workspace not found.' }, { status: 404 });
    }
    if (!hasWorkspacePermission(summary.role, 'members:manage')) {
      return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });
    }
    const res = await removeWorkspaceMember({
      workspace: summary.workspace,
      actorUid: auth.user.uid,
      actorEmail: auth.user.email,
      targetUserId: parsed.data.userId,
    });
    if (!res.ok) {
      return NextResponse.json({ error: res.error }, { status: 400 });
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: 'Unable to remove member.' }, { status: 500 });
  }
}
