import { NextResponse } from 'next/server';
import { requireActiveUser } from '@/lib/auth/authorize';
import { getAdminAuth } from '@/lib/firebase/admin';
import {
  forbiddenOriginResponse,
  isAllowedOrigin,
  payloadTooLargeResponse,
  rateLimitedResponse,
  readJsonWithLimit,
} from '@/lib/security/http';
import { checkRateLimit } from '@/lib/security/rateLimit';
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

  const limit = await checkRateLimit('ws-mutate', auth.user.uid, 30, 60, req.signal, {
    failClosed: true,
  });
  if (!limit.ok) {
    return rateLimitedResponse('Too many workspace updates. Please slow down.', limit.retryAfter);
  }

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
    // F-19: Resolve & verify member identity against Firebase Auth when Admin Auth is configured.
    // Allows email-only invites while returning one generic error for mismatch or unknown account
    // to prevent email enumeration.
    const adminAuth = getAdminAuth();
    let resolvedUserId = parsed.data.userId;
    if (adminAuth) {
      try {
        const userRecord = await adminAuth.getUserByEmail(parsed.data.email);
        if (parsed.data.userId && userRecord.uid !== parsed.data.userId) {
          return NextResponse.json(
            { error: 'Unable to add member with the provided account details.' },
            { status: 400 }
          );
        }
        resolvedUserId = userRecord.uid;
      } catch {
        return NextResponse.json(
          { error: 'Unable to add member with the provided account details.' },
          { status: 400 }
        );
      }
    }
    if (!resolvedUserId) {
      return NextResponse.json(
        { error: 'Member lookup by email requires Firebase Admin Auth.' },
        { status: 503 }
      );
    }
    const res = await upsertWorkspaceMember({
      workspace: summary.workspace,
      actorUid: auth.user.uid,
      actorEmail: auth.user.email,
      userId: resolvedUserId,
      email: parsed.data.email,
      role: parsed.data.role,
      isPlatformAdmin: auth.user.role === 'admin',
    });
    if (!res.ok) {
      return NextResponse.json({ error: res.error }, { status: res.status });
    }
    return NextResponse.json({ member: res.member }, { status: res.created ? 201 : 200 });
  } catch {
    return NextResponse.json({ error: 'Unable to update member.' }, { status: 500 });
  }
}

export async function DELETE(req: Request, context: { params: Promise<{ workspaceId: string }> }) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
  const auth = await requireActiveUser(req);
  if ('response' in auth) return auth.response;
  const { workspaceId } = await context.params;

  const limit = await checkRateLimit('ws-mutate', auth.user.uid, 30, 60, req.signal, {
    failClosed: true,
  });
  if (!limit.ok) {
    return rateLimitedResponse('Too many workspace updates. Please slow down.', limit.retryAfter);
  }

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
      actorRole: summary.role,
      targetUserId: parsed.data.userId,
      isPlatformAdmin: auth.user.role === 'admin',
    });
    if (!res.ok) {
      return NextResponse.json({ error: res.error }, { status: res.status });
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: 'Unable to remove member.' }, { status: 500 });
  }
}
