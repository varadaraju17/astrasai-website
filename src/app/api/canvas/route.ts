import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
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

export const runtime = 'nodejs';

const COLLECTION = 'workspace_canvas_snapshots';
const SAFE_KEY_RE = /^[a-zA-Z0-9_-]{1,60}$/;
const SAFE_ID_RE = /^[a-zA-Z0-9_-]{1,80}$/;

const snapshotSchema = z.object({
  docKey: z.string().trim().regex(SAFE_KEY_RE, 'Invalid docKey.').default('default'),
  label: z.string().trim().min(1).max(80).default('Saved revision'),
  content: z.string().min(1).max(50_000),
});

interface CanvasSnapshotRecord {
  id: string;
  ownerUid: string;
  docKey: string;
  label: string;
  content: string;
  createdAt: string;
}

export async function GET(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
  const auth = await requireActiveUser(req);
  if ('response' in auth) return auth.response;

  const limit = await checkRateLimit('v51-canvas-read', auth.user.uid, 60, 60, req.signal, {
    failClosed: true,
  });
  if (!limit.ok) return rateLimitedResponse('Too many canvas requests.', limit.retryAfter);

  const db = getAdminDb();
  if (!db) {
    return NextResponse.json({ snapshots: [] }, { headers: { 'Cache-Control': 'no-store' } });
  }

  const docKey = new URL(req.url).searchParams.get('docKey')?.trim() || 'default';
  if (!SAFE_KEY_RE.test(docKey)) {
    return NextResponse.json({ error: 'Invalid docKey.' }, { status: 400 });
  }

  try {
    const snap = await db
      .collection(COLLECTION)
      .where('ownerUid', '==', auth.user.uid)
      .where('docKey', '==', docKey)
      .limit(30)
      .get();

    const snapshots = snap.docs
      .map((d) => d.data() as CanvasSnapshotRecord)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

    return NextResponse.json({ snapshots }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'Unable to load snapshots.' }, { status: 503 });
  }
}

export async function POST(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
  const auth = await requireActiveUser(req);
  if ('response' in auth) return auth.response;

  const limit = await checkRateLimit('v51-canvas-write', auth.user.uid, 40, 60, req.signal, {
    failClosed: true,
  });
  if (!limit.ok) return rateLimitedResponse('Too many canvas saves.', limit.retryAfter);

  const body = await readJsonWithLimit(req, 64_000);
  if (!body.ok) {
    return body.reason === 'too_large'
      ? payloadTooLargeResponse()
      : NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const parsed = snapshotSchema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Provide valid canvas snapshot data.' }, { status: 400 });
  }

  const db = getAdminDb();
  if (!db) return NextResponse.json({ error: 'Database unavailable.' }, { status: 503 });

  const record: CanvasSnapshotRecord = {
    id: crypto.randomUUID(),
    ownerUid: auth.user.uid,
    docKey: parsed.data.docKey,
    label: parsed.data.label,
    content: parsed.data.content,
    createdAt: new Date().toISOString(),
  };

  try {
    await db.collection(COLLECTION).doc(record.id).set(record);
    return NextResponse.json(
      { snapshot: record },
      { status: 201, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch {
    return NextResponse.json({ error: 'Unable to save snapshot.' }, { status: 503 });
  }
}

export async function DELETE(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
  const auth = await requireActiveUser(req);
  if ('response' in auth) return auth.response;

  const limit = await checkRateLimit('v51-canvas-delete', auth.user.uid, 30, 60, req.signal, {
    failClosed: true,
  });
  if (!limit.ok) return rateLimitedResponse('Too many canvas deletions.', limit.retryAfter);

  const id = new URL(req.url).searchParams.get('id')?.trim() || '';
  if (!SAFE_ID_RE.test(id)) {
    return NextResponse.json({ error: 'Invalid snapshot id.' }, { status: 400 });
  }

  const db = getAdminDb();
  if (!db) return NextResponse.json({ error: 'Database unavailable.' }, { status: 503 });

  try {
    const ref = db.collection(COLLECTION).doc(id);
    const snap = await ref.get();
    if (!snap.exists) return NextResponse.json({ error: 'Snapshot not found.' }, { status: 404 });

    const data = snap.data() as CanvasSnapshotRecord;
    if (data.ownerUid !== auth.user.uid && auth.user.role !== 'admin') {
      return NextResponse.json({ error: 'Snapshot not found.' }, { status: 404 });
    }

    await ref.delete();
    return NextResponse.json({ deleted: true }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'Unable to delete snapshot.' }, { status: 503 });
  }
}
