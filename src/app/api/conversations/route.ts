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
import { isRoleAtLeast } from '@/lib/workspace/rbac';
import { getWorkspaceForMember } from '@/lib/workspace/store';
import { createConversationSchema } from '@/lib/v4/foundation';
import {
  canUseProjectLink,
  createConversation,
  deleteConversation,
  getConversationById,
  listConversations,
} from '@/lib/v4/store';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
  const auth = await requireActiveUser(req);
  if ('response' in auth) return auth.response;

  const url = new URL(req.url);
  const workspaceId = url.searchParams.get('workspaceId')?.trim() || undefined;
  const projectId = url.searchParams.get('projectId')?.trim() || undefined;

  if (workspaceId) {
    const summary = await getWorkspaceForMember(
      workspaceId,
      auth.user.uid,
      auth.user.role === 'admin'
    );
    if (!summary) return NextResponse.json({ error: 'Workspace not found.' }, { status: 404 });
  }

  const limit = await checkRateLimit('v4-conv-read', auth.user.uid, 60, 60, req.signal, {
    failClosed: true,
  });
  if (!limit.ok) return rateLimitedResponse('Too many conversation requests.', limit.retryAfter);

  try {
    if (!(await canUseProjectLink({ workspaceId, projectId, userId: auth.user.uid }))) {
      return NextResponse.json({ error: 'Project not found.' }, { status: 404 });
    }
    const conversations = await listConversations({
      userId: auth.user.uid,
      workspaceId,
      projectId,
    });
    return NextResponse.json({ conversations }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'Unable to load conversations.' }, { status: 503 });
  }
}

export async function POST(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
  const auth = await requireActiveUser(req);
  if ('response' in auth) return auth.response;

  const limit = await checkRateLimit('v4-conv-write', auth.user.uid, 40, 60, req.signal, {
    failClosed: true,
  });
  if (!limit.ok) return rateLimitedResponse('Too many conversation updates.', limit.retryAfter);

  const body = await readJsonWithLimit(req, 4096);
  if (!body.ok) {
    return body.reason === 'too_large'
      ? payloadTooLargeResponse()
      : NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }
  const parsed = createConversationSchema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Provide a valid conversation title.' }, { status: 400 });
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
        { error: 'Viewers cannot create workspace conversations.' },
        { status: 403 }
      );
    }
    derivedOrgId = summary.workspace.orgId;
  }

  try {
    if (
      !(await canUseProjectLink({
        workspaceId: parsed.data.workspaceId,
        projectId: parsed.data.projectId,
        userId: auth.user.uid,
      }))
    ) {
      return NextResponse.json({ error: 'Project not found.' }, { status: 404 });
    }
    const conversation = await createConversation({
      userId: auth.user.uid,
      title: parsed.data.title,
      workspaceId: parsed.data.workspaceId,
      orgId: derivedOrgId,
      projectId: parsed.data.projectId,
      agentId: parsed.data.agentId,
    });
    return NextResponse.json(
      { conversation },
      { status: 201, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch {
    return NextResponse.json({ error: 'Unable to create conversation.' }, { status: 503 });
  }
}

export async function DELETE(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
  const auth = await requireActiveUser(req);
  if ('response' in auth) return auth.response;

  const id = new URL(req.url).searchParams.get('id')?.trim() || '';
  if (!id || id.length > 80) {
    return NextResponse.json({ error: 'Missing conversation id.' }, { status: 400 });
  }
  const existing = await getConversationById(id);
  if (!existing) return NextResponse.json({ error: 'Conversation not found.' }, { status: 404 });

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
      return NextResponse.json({ error: 'Conversation not found.' }, { status: 404 });
    }
    const canDelete =
      isRoleAtLeast(summary.role, 'admin') ||
      (isRoleAtLeast(summary.role, 'editor') && existing.userId === auth.user.uid);
    if (!canDelete) {
      return NextResponse.json(
        { error: 'Insufficient role to delete conversation.' },
        { status: 403 }
      );
    }
  } else if (existing.userId !== auth.user.uid && auth.user.role !== 'admin') {
    return NextResponse.json({ error: 'Conversation not found.' }, { status: 404 });
  }

  await deleteConversation(id);
  return NextResponse.json({ deleted: true }, { headers: { 'Cache-Control': 'no-store' } });
}
