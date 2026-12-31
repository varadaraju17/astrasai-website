import crypto from 'node:crypto';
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
import { isRoleAtLeast } from '@/lib/workspace/rbac';
import { getWorkspaceForMember } from '@/lib/workspace/store';
import {
  extractTemplateVariables,
  promptTemplateSchema,
  type PromptTemplateRecord,
} from '@/lib/v51/promptLibrary';

export const runtime = 'nodejs';

const COLLECTION = 'workspace_prompts';

export async function GET(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
  const auth = await requireActiveUser(req);
  if ('response' in auth) return auth.response;

  const limit = await checkRateLimit('v51-prompts-read', auth.user.uid, 60, 60, req.signal);
  if (!limit.ok) return rateLimitedResponse('Too many prompt requests.', limit.retryAfter);

  const db = getAdminDb();
  if (!db) return NextResponse.json({ prompts: [] }, { headers: { 'Cache-Control': 'no-store' } });

  const workspaceId = new URL(req.url).searchParams.get('workspaceId')?.trim() || undefined;
  if (workspaceId) {
    if (workspaceId.length > 80) {
      return NextResponse.json({ error: 'Invalid workspaceId.' }, { status: 400 });
    }
    const member = await getWorkspaceForMember(
      workspaceId,
      auth.user.uid,
      auth.user.role === 'admin'
    );
    if (!member) return NextResponse.json({ error: 'Workspace not found.' }, { status: 404 });
  }

  const query = workspaceId
    ? db.collection(COLLECTION).where('workspaceId', '==', workspaceId).limit(100)
    : db.collection(COLLECTION).where('ownerUid', '==', auth.user.uid).limit(100);

  const snap = await query.get();
  const prompts = snap.docs
    .map((doc) => doc.data() as PromptTemplateRecord)
    .filter((p) => p.visibility === 'workspace' || p.ownerUid === auth.user.uid)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  return NextResponse.json({ prompts }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
  const auth = await requireActiveUser(req);
  if ('response' in auth) return auth.response;

  const limit = await checkRateLimit('v51-prompts-write', auth.user.uid, 30, 60, req.signal);
  if (!limit.ok) return rateLimitedResponse('Too many prompt mutations.', limit.retryAfter);

  const body = await readJsonWithLimit(req, 16_384);
  if (!body.ok) {
    return body.reason === 'too_large'
      ? payloadTooLargeResponse()
      : NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const parsed = promptTemplateSchema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Provide valid prompt details.' }, { status: 400 });
  }

  if (parsed.data.workspaceId) {
    const member = await getWorkspaceForMember(
      parsed.data.workspaceId,
      auth.user.uid,
      auth.user.role === 'admin'
    );
    if (!member) return NextResponse.json({ error: 'Workspace not found.' }, { status: 404 });
    if (!isRoleAtLeast(member.role, 'editor')) {
      return NextResponse.json({ error: 'Viewers cannot create prompts.' }, { status: 403 });
    }
  }

  const db = getAdminDb();
  if (!db) return NextResponse.json({ error: 'Database unavailable.' }, { status: 503 });

  const nowIso = new Date().toISOString();
  const record: PromptTemplateRecord = {
    id: crypto.randomUUID(),
    workspaceId: parsed.data.workspaceId ?? null,
    ownerUid: auth.user.uid,
    title: parsed.data.title,
    category: parsed.data.category,
    description: parsed.data.description,
    body: parsed.data.body,
    visibility: parsed.data.visibility,
    variables: extractTemplateVariables(parsed.data.body),
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  await db.collection(COLLECTION).doc(record.id).set(record);
  return NextResponse.json(
    { prompt: record },
    { status: 201, headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function DELETE(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
  const auth = await requireActiveUser(req);
  if ('response' in auth) return auth.response;

  const id = new URL(req.url).searchParams.get('id')?.trim() || '';
  if (!id || id.length > 80) {
    return NextResponse.json({ error: 'Missing prompt id.' }, { status: 400 });
  }

  const db = getAdminDb();
  if (!db) return NextResponse.json({ error: 'Database unavailable.' }, { status: 503 });

  const ref = db.collection(COLLECTION).doc(id);
  const snap = await ref.get();
  if (!snap.exists) return NextResponse.json({ error: 'Prompt not found.' }, { status: 404 });

  const existing = snap.data() as PromptTemplateRecord;
  const isOwner = existing.ownerUid === auth.user.uid;
  const isAdmin = auth.user.role === 'admin';
  if (!isOwner && !isAdmin) {
    if (!existing.workspaceId) {
      return NextResponse.json({ error: 'Prompt not found.' }, { status: 404 });
    }
    const member = await getWorkspaceForMember(existing.workspaceId, auth.user.uid, false);
    if (!member || !isRoleAtLeast(member.role, 'admin')) {
      return NextResponse.json({ error: 'Insufficient role to delete prompt.' }, { status: 403 });
    }
  }

  await ref.delete();
  return NextResponse.json({ deleted: true }, { headers: { 'Cache-Control': 'no-store' } });
}
