import { NextResponse } from 'next/server';
import { requireActiveUser } from '@/lib/auth/authorize';
import { getAdminDb } from '@/lib/firebase/admin';
import { forbiddenOriginResponse, isAllowedOrigin } from '@/lib/security/http';

export const runtime = 'nodejs';

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  const authorization = await requireActiveUser(req);
  if (authorization.response) return authorization.response;
  const { user } = authorization;

  const { id } = await context.params;
  if (!id || id.length > 100 || id.includes('/')) {
    return NextResponse.json({ error: 'Invalid ID.' }, { status: 400 });
  }

  const db = getAdminDb();
  if (!db) return NextResponse.json({ error: 'Database unavailable.' }, { status: 503 });

  const doc = await db.collection('saved_previews').doc(id).get();
  if (!doc.exists) return NextResponse.json({ error: 'Preview not found.' }, { status: 404 });

  const data = doc.data() as {
    userId?: string;
    html?: string;
    businessName?: string;
    industry?: string;
  };
  if (data.userId !== user.uid && user.role !== 'admin') {
    return NextResponse.json({ error: 'Preview not found.' }, { status: 404 });
  }

  return NextResponse.json(
    {
      id: doc.id,
      businessName: data.businessName || 'Untitled Preview',
      industry: data.industry || 'General',
      html: data.html || '',
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function DELETE(req: Request, context: { params: Promise<{ id: string }> }) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
  const authorization = await requireActiveUser(req);
  if (authorization.response) return authorization.response;
  const { user } = authorization;

  const { id } = await context.params;
  if (!id || id.length > 100 || id.includes('/')) {
    return NextResponse.json({ error: 'Invalid ID.' }, { status: 400 });
  }

  const db = getAdminDb();
  if (!db) return NextResponse.json({ error: 'Database unavailable.' }, { status: 503 });

  const ref = db.collection('saved_previews').doc(id);
  const doc = await ref.get();
  if (!doc.exists) return NextResponse.json({ error: 'Preview not found.' }, { status: 404 });

  const data = doc.data() as { userId?: string };
  if (data.userId !== user.uid && user.role !== 'admin') {
    return NextResponse.json({ error: 'Preview not found.' }, { status: 404 });
  }

  await ref.delete();
  return NextResponse.json({ ok: true });
}
