import { NextResponse } from 'next/server';
import { getOptionalAuthUser } from '@/lib/auth/session';
import { getAdminDb } from '@/lib/firebase/admin';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  const user = await getOptionalAuthUser(req);
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  if (user.role !== 'admin') return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });

  const db = getAdminDb();
  if (!db) return NextResponse.json({ usageLogs: [], adminLogs: [] });

  try {
    const [usageSnap, adminSnap] = await Promise.all([
      db.collection('usage_events').limit(100).get(),
      db.collection('admin_logs').limit(100).get(),
    ]);

    const usageLogs = usageSnap.docs
      .map((doc) => {
        const d = doc.data() as {
          userId?: string;
          tool?: string;
          provider?: string;
          ok?: boolean;
          promptTokens?: number;
          completionTokens?: number;
          totalTokens?: number;
          createdAt?: { toDate?: () => Date };
        };
        const dt = d.createdAt?.toDate ? d.createdAt.toDate() : new Date(0);
        return {
          id: doc.id,
          userId: d.userId || 'guest',
          tool: d.tool || 'unknown',
          provider: d.provider || 'n/a',
          ok: Boolean(d.ok),
          ...(typeof d.promptTokens === 'number' ? { promptTokens: d.promptTokens } : {}),
          ...(typeof d.completionTokens === 'number'
            ? { completionTokens: d.completionTokens }
            : {}),
          ...(typeof d.totalTokens === 'number' ? { totalTokens: d.totalTokens } : {}),
          createdAt: dt.toISOString(),
          sortMs: dt.getTime(),
        };
      })
      .sort((a, b) => b.sortMs - a.sortMs)
      .slice(0, 60)
      .map(({ sortMs: _omit, ...rest }) => rest);

    const adminLogs = adminSnap.docs
      .map((doc) => {
        const d = doc.data() as {
          actorEmail?: string;
          action?: string;
          target?: string;
          details?: string;
          createdAt?: { toDate?: () => Date };
        };
        const dt = d.createdAt?.toDate ? d.createdAt.toDate() : new Date(0);
        return {
          id: doc.id,
          actorEmail: d.actorEmail || 'system',
          action: d.action || 'action',
          target: d.target || '',
          details: d.details || '',
          createdAt: dt.toISOString(),
          sortMs: dt.getTime(),
        };
      })
      .sort((a, b) => b.sortMs - a.sortMs)
      .slice(0, 60)
      .map(({ sortMs: _omit, ...rest }) => rest);

    return NextResponse.json({ usageLogs, adminLogs }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ usageLogs: [], adminLogs: [] });
  }
}
