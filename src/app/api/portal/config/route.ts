import { NextResponse } from 'next/server';
import { requireActiveUser } from '@/lib/auth/authorize';
import { getAdminDb } from '@/lib/firebase/admin';
import {
  forbiddenOriginResponse,
  isAllowedOrigin,
  payloadTooLargeResponse,
  rateLimitedResponse,
  readJsonWithLimit,
} from '@/lib/security/http';
import { checkRateLimit } from '@/lib/security/rateLimit';
import {
  DEFAULT_WHITE_LABEL,
  whiteLabelConfigSchema,
  type WhiteLabelConfig,
} from '@/lib/v6/portalAndBilling';
import { isRoleAtLeast } from '@/lib/workspace/rbac';
import { getWorkspaceForMember } from '@/lib/workspace/store';

export const runtime = 'nodejs';

const COLLECTION = 'workspace_portal_configs';
const SAFE_ID_RE = /^[a-zA-Z0-9_-]{1,80}$/;

export async function GET(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
  const auth = await requireActiveUser(req);
  if ('response' in auth) return auth.response;

  const limit = await checkRateLimit('v6-portal-read', auth.user.uid, 60, 60, req.signal, {
    failClosed: true,
  });
  if (!limit.ok) return rateLimitedResponse('Too many portal requests.', limit.retryAfter);

  const db = getAdminDb();
  if (!db) {
    return NextResponse.json(
      { config: DEFAULT_WHITE_LABEL, persisted: false },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const workspaceId = new URL(req.url).searchParams.get('workspaceId')?.trim() || '';
  if (workspaceId) {
    if (!SAFE_ID_RE.test(workspaceId)) {
      return NextResponse.json({ error: 'Invalid workspaceId.' }, { status: 400 });
    }
    const member = await getWorkspaceForMember(
      workspaceId,
      auth.user.uid,
      auth.user.role === 'admin'
    );
    if (!member) return NextResponse.json({ error: 'Workspace not found.' }, { status: 404 });
  }

  try {
    const docId = workspaceId ? `ws_${workspaceId}` : `user_${auth.user.uid}`;
    const snap = await db.collection(COLLECTION).doc(docId).get();
    const config = snap.exists ? (snap.data()?.config as WhiteLabelConfig) : DEFAULT_WHITE_LABEL;

    return NextResponse.json(
      { config, persisted: snap.exists },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch {
    return NextResponse.json({ error: 'Unable to load portal config.' }, { status: 503 });
  }
}

export async function PUT(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
  const auth = await requireActiveUser(req);
  if ('response' in auth) return auth.response;

  const limit = await checkRateLimit('v6-portal-write', auth.user.uid, 20, 60, req.signal, {
    failClosed: true,
  });
  if (!limit.ok) return rateLimitedResponse('Too many portal updates.', limit.retryAfter);

  const body = await readJsonWithLimit(req, 8_192);
  if (!body.ok) {
    return body.reason === 'too_large'
      ? payloadTooLargeResponse()
      : NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const raw = (body.data ?? {}) as Record<string, unknown>;
  const workspaceId = typeof raw.workspaceId === 'string' ? raw.workspaceId.trim() : '';
  if (workspaceId && !SAFE_ID_RE.test(workspaceId)) {
    return NextResponse.json({ error: 'Invalid workspaceId.' }, { status: 400 });
  }

  const parsed = whiteLabelConfigSchema.safeParse(raw.config ?? raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid branding config.' },
      { status: 400 }
    );
  }

  if (workspaceId) {
    const member = await getWorkspaceForMember(
      workspaceId,
      auth.user.uid,
      auth.user.role === 'admin'
    );
    if (!member) return NextResponse.json({ error: 'Workspace not found.' }, { status: 404 });
    if (!isRoleAtLeast(member.role, 'admin')) {
      return NextResponse.json(
        { error: 'Admin or owner role required to update portal branding.' },
        { status: 403 }
      );
    }
  }

  const db = getAdminDb();
  if (!db) return NextResponse.json({ error: 'Database unavailable.' }, { status: 503 });

  try {
    const docId = workspaceId ? `ws_${workspaceId}` : `user_${auth.user.uid}`;
    await db
      .collection(COLLECTION)
      .doc(docId)
      .set({
        ownerUid: auth.user.uid,
        workspaceId: workspaceId || null,
        config: parsed.data,
        updatedAt: new Date().toISOString(),
      });

    return NextResponse.json(
      { config: parsed.data, persisted: true },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch {
    return NextResponse.json({ error: 'Unable to save portal config.' }, { status: 503 });
  }
}
