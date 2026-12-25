import { NextResponse } from 'next/server';
import { requireActiveUser } from '@/lib/auth/authorize';
import { getAdminDb } from '@/lib/firebase/admin';
import { rateLimitedResponse } from '@/lib/security/http';
import { checkRateLimit } from '@/lib/security/rateLimit';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  const authorization = await requireActiveUser(req, 'admin');
  if (authorization.response) return authorization.response;

  const limit = await checkRateLimit('admin-logs', authorization.user.uid, 30, 60);
  if (!limit.ok) {
    return rateLimitedResponse('Too many requests. Please slow down.', limit.retryAfter);
  }

  const db = getAdminDb();
  if (!db) return NextResponse.json({ error: 'Database unavailable.' }, { status: 503 });

  try {
    const [usageSnap, adminSnap] = await Promise.all([
      db.collection('usage_events').orderBy('createdAt', 'desc').limit(60).get(),
      db.collection('admin_logs').orderBy('createdAt', 'desc').limit(60).get(),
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

    return NextResponse.json(
      { usageLogs, adminLogs },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch {
    return NextResponse.json({ error: 'Could not load admin logs.' }, { status: 503 });
  }
}
