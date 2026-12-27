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
import { hasWorkspacePermission } from '@/lib/workspace/rbac';
import { getWorkspaceForMember, updateWorkspaceSettings } from '@/lib/workspace/store';
import { updateWorkspaceSchema } from '@/lib/workspace/types';

export async function GET(req: Request, context: { params: Promise<{ workspaceId: string }> }) {
  const auth = await requireActiveUser(req);
  if ('response' in auth) return auth.response;
  const { workspaceId } = await context.params;
  if (!workspaceId || workspaceId.length > 80) {
    return NextResponse.json({ error: 'Invalid workspace ID.' }, { status: 400 });
  }

  const limit = await checkRateLimit('ws-mutate', auth.user.uid, 30, 60, req.signal, {
    failClosed: true,
  });
  if (!limit.ok) {
    return rateLimitedResponse('Too many workspace updates. Please slow down.', limit.retryAfter);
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
    return NextResponse.json(summary, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'Unable to load workspace.' }, { status: 500 });
  }
}

export async function PATCH(req: Request, context: { params: Promise<{ workspaceId: string }> }) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
  const auth = await requireActiveUser(req);
  if ('response' in auth) return auth.response;
  const { workspaceId } = await context.params;
  if (!workspaceId || workspaceId.length > 80) {
    return NextResponse.json({ error: 'Invalid workspace ID.' }, { status: 400 });
  }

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
  const parsed = updateWorkspaceSchema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid workspace update fields.' }, { status: 400 });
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
    if (!hasWorkspacePermission(summary.role, 'workspace:update')) {
      return NextResponse.json({ error: 'Insufficient workspace permissions.' }, { status: 403 });
    }
    const workspace = await updateWorkspaceSettings({
      workspace: summary.workspace,
      actorUid: auth.user.uid,
      actorEmail: auth.user.email,
      patch: parsed.data,
    });
    return NextResponse.json({ workspace, role: summary.role });
  } catch {
    return NextResponse.json({ error: 'Unable to update workspace.' }, { status: 500 });
  }
}
