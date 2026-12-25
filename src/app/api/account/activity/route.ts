import { NextResponse } from 'next/server';
import { requireActiveUser } from '@/lib/auth/authorize';
import { getAdminDb } from '@/lib/firebase/admin';
import { rateLimitedResponse } from '@/lib/security/http';
import { checkRateLimit } from '@/lib/security/rateLimit';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  const authorization = await requireActiveUser(req);
  if (authorization.response) return authorization.response;
  const { user } = authorization;

  const limit = await checkRateLimit('account-activity', user.uid, 30, 60);
  if (!limit.ok) {
    return rateLimitedResponse('Too many requests. Please slow down.', limit.retryAfter);
  }

  const db = getAdminDb();
  if (!db) return NextResponse.json({ error: 'Database unavailable.' }, { status: 503 });

  try {
    const snap = await db
      .collection('usage_events')
      .where('userId', '==', user.uid)
      .orderBy('createdAt', 'desc')
      .limit(25)
      .get();
    const events = snap.docs.map((doc) => {
      const d = doc.data() as {
        tool?: string;
        provider?: string;
        ok?: boolean;
        createdAt?: { toDate?: () => Date };
      };
      return {
        id: doc.id,
        tool: d.tool || 'unknown',
        provider: d.provider || 'n/a',
        ok: Boolean(d.ok),
        createdAt: d.createdAt?.toDate ? d.createdAt.toDate().toISOString() : '',
      };
    });

    return NextResponse.json({ events }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'Could not load account activity.' }, { status: 503 });
  }
}
