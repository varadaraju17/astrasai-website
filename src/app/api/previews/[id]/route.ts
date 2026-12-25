import { NextResponse } from 'next/server';
import { requireActiveUser } from '@/lib/auth/authorize';
import { getAdminDb } from '@/lib/firebase/admin';
import {
  forbiddenOriginResponse,
  isAllowedOrigin,
  rateLimitedResponse,
} from '@/lib/security/http';
import { checkRateLimit } from '@/lib/security/rateLimit';

export const runtime = 'nodejs';

function isValidFirestoreDocId(id: string): boolean {
  if (!id || id.length > 100 || id.includes('/')) return false;
  if (id === '.' || id === '..') return false;
  if (/^__.*__$/.test(id)) return false;
  return true;
}

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  const authorization = await requireActiveUser(req);
  if (authorization.response) return authorization.response;
  const { user } = authorization;

  const limit = await checkRateLimit('previews-read', user.uid, 60, 60);
  if (!limit.ok) {
    return rateLimitedResponse('Too many requests. Please slow down.', limit.retryAfter);
  }

  const { id } = await context.params;
  if (!isValidFirestoreDocId(id)) {
    return NextResponse.json({ error: 'Invalid ID.' }, { status: 400 });
  }

  const db = getAdminDb();
  if (!db) return NextResponse.json({ error: 'Database unavailable.' }, { status: 503 });

  try {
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
  } catch {
    return NextResponse.json({ error: 'Could not load preview.' }, { status: 503 });
  }
}

export async function DELETE(req: Request, context: { params: Promise<{ id: string }> }) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
  const authorization = await requireActiveUser(req);
  if (authorization.response) return authorization.response;
  const { user } = authorization;

  const limit = await checkRateLimit('previews-del', user.uid, 30, 60);
  if (!limit.ok) {
    return rateLimitedResponse('Too many delete requests. Please slow down.', limit.retryAfter);
  }

  const { id } = await context.params;
  if (!isValidFirestoreDocId(id)) {
    return NextResponse.json({ error: 'Invalid ID.' }, { status: 400 });
  }

  const db = getAdminDb();
  if (!db) return NextResponse.json({ error: 'Database unavailable.' }, { status: 503 });

  try {
    const ref = db.collection('saved_previews').doc(id);
    const doc = await ref.get();
    if (!doc.exists) return NextResponse.json({ error: 'Preview not found.' }, { status: 404 });

    const data = doc.data() as { userId?: string };
    if (data.userId !== user.uid && user.role !== 'admin') {
      return NextResponse.json({ error: 'Preview not found.' }, { status: 404 });
    }

    await ref.delete();
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: 'Could not delete preview.' }, { status: 503 });
  }
}
