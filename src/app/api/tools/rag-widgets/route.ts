import { FieldValue } from 'firebase-admin/firestore';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireActiveUser } from '@/lib/auth/authorize';
import { getAdminDb } from '@/lib/firebase/admin';
import {
  forbiddenOriginResponse,
  isAllowedOrigin,
  payloadTooLargeResponse,
  readJsonWithLimit,
} from '@/lib/security/http';

export const runtime = 'nodejs';

const widgetSchema = z.object({
  workspaceId: z.string().trim().min(1).max(80),
  name: z.string().trim().min(1).max(60),
  primaryColor: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/, 'Use a valid #RRGGBB color.')
    .default('#3B82F6'),
  greeting: z.string().trim().min(1).max(180).default('Hi! How can I help you today?'),
  allowedOrigins: z.array(z.string().trim().url().max(160)).max(10).default([]),
  active: z.boolean().default(true),
});

export async function GET(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
  const auth = await requireActiveUser(req);
  if (auth.response) return auth.response;

  const db = getAdminDb();
  if (!db) return NextResponse.json({ error: 'Database unavailable.' }, { status: 503 });

  const snap = await db
    .collection('rag_widgets')
    .where('userId', '==', auth.user.uid)
    .limit(25)
    .get();

  const widgets = snap.docs.map((doc) => {
    const d = doc.data();
    return {
      id: doc.id,
      workspaceId: String(d.workspaceId || ''),
      name: String(d.name || 'Support Widget'),
      primaryColor: String(d.primaryColor || '#3B82F6'),
      greeting: String(d.greeting || 'Hi! How can I help you today?'),
      allowedOrigins: Array.isArray(d.allowedOrigins) ? d.allowedOrigins.map(String) : [],
      active: d.active !== false,
    };
  });
  return NextResponse.json({ widgets }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
  const auth = await requireActiveUser(req);
  if (auth.response) return auth.response;

  const body = await readJsonWithLimit(req, 4096);
  if (!body.ok) {
    return body.reason === 'too_large'
      ? payloadTooLargeResponse()
      : NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const parsed = widgetSchema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid widget configuration.' },
      { status: 400 }
    );
  }

  const db = getAdminDb();
  if (!db) return NextResponse.json({ error: 'Database unavailable.' }, { status: 503 });

  const wsDoc = await db.collection('rag_workspaces').doc(parsed.data.workspaceId).get();
  if (!wsDoc.exists || wsDoc.data()?.userId !== auth.user.uid) {
    return NextResponse.json({ error: 'Workspace not found.' }, { status: 404 });
  }

  const sanitizedOrigins = parsed.data.allowedOrigins
    .map((o) => {
      try {
        return new URL(o).origin;
      } catch {
        return '';
      }
    })
    .filter((o) => o.startsWith('https://') || o.startsWith('http://localhost'));

  const ref = await db.collection('rag_widgets').add({
    userId: auth.user.uid,
    workspaceId: parsed.data.workspaceId,
    name: parsed.data.name,
    primaryColor: parsed.data.primaryColor,
    greeting: parsed.data.greeting,
    allowedOrigins: Array.from(new Set(sanitizedOrigins)),
    active: parsed.data.active,
    createdAt: FieldValue.serverTimestamp(),
  });

  return NextResponse.json(
    {
      widget: {
        id: ref.id,
        ...parsed.data,
        allowedOrigins: Array.from(new Set(sanitizedOrigins)),
      },
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function DELETE(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
  const auth = await requireActiveUser(req);
  if (auth.response) return auth.response;

  const id = new URL(req.url).searchParams.get('id')?.trim() || '';
  if (!id || id.length > 80) {
    return NextResponse.json({ error: 'Missing widget id.' }, { status: 400 });
  }

  const db = getAdminDb();
  if (!db) return NextResponse.json({ error: 'Database unavailable.' }, { status: 503 });

  const ref = db.collection('rag_widgets').doc(id);
  const snap = await ref.get();
  if (!snap.exists || snap.data()?.userId !== auth.user.uid) {
    return NextResponse.json({ error: 'Widget not found.' }, { status: 404 });
  }

  await ref.delete();
  return NextResponse.json({ deleted: true }, { headers: { 'Cache-Control': 'no-store' } });
}
