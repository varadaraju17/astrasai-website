import { NextResponse } from 'next/server';
import { requireActiveUser } from '@/lib/auth/authorize';
import { getAdminDb } from '@/lib/firebase/admin';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  const authorization = await requireActiveUser(req);
  if (authorization.response) return authorization.response;
  const { user } = authorization;

  const db = getAdminDb();
  if (!db) return NextResponse.json({ events: [] });

  try {
    const snap = await db
      .collection('usage_events')
      .where('userId', '==', user.uid)
      .limit(40)
      .get();
    const events = snap.docs
      .map((doc) => {
        const d = doc.data() as {
          tool?: string;
          provider?: string;
          ok?: boolean;
          createdAt?: { toDate?: () => Date };
        };
        const dt = d.createdAt?.toDate ? d.createdAt.toDate() : new Date(0);
        return {
          id: doc.id,
          tool: d.tool || 'unknown',
          provider: d.provider || 'n/a',
          ok: Boolean(d.ok),
          createdAt: dt.toISOString(),
          sortMs: dt.getTime(),
        };
      })
      .sort((a, b) => b.sortMs - a.sortMs)
      .slice(0, 25)
      .map(({ sortMs: _omit, ...rest }) => rest);

    return NextResponse.json({ events }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'Could not load account activity.' }, { status: 503 });
  }
}
