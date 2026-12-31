import { NextResponse } from 'next/server';
import { requireActiveUser } from '@/lib/auth/authorize';
import { getAdminDb } from '@/lib/firebase/admin';
import { forbiddenOriginResponse, isAllowedOrigin, rateLimitedResponse } from '@/lib/security/http';
import { checkRateLimit } from '@/lib/security/rateLimit';
import { getWorkspaceForMember } from '@/lib/workspace/store';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
  const auth = await requireActiveUser(req);
  if (auth.response) return auth.response;

  const limit = await checkRateLimit('rag-unanswered-read', auth.user.uid, 60, 60, req.signal);
  if (!limit.ok) {
    return rateLimitedResponse('Too many unanswered inbox requests.', limit.retryAfter);
  }

  const db = getAdminDb();
  if (!db) return NextResponse.json({ error: 'Database unavailable.' }, { status: 503 });

  const isAdmin = auth.user.role === 'admin';
  const enterpriseWorkspaceId =
    new URL(req.url).searchParams.get('enterpriseWorkspaceId')?.trim() || '';
  let docs: FirebaseFirestore.QueryDocumentSnapshot[];

  if (enterpriseWorkspaceId) {
    if (enterpriseWorkspaceId.length > 80) {
      return NextResponse.json({ error: 'Invalid enterprise workspace id.' }, { status: 400 });
    }
    const member = await getWorkspaceForMember(enterpriseWorkspaceId, auth.user.uid, isAdmin);
    if (!member) {
      return NextResponse.json({ error: 'Workspace not found.' }, { status: 404 });
    }
    const wsSnap = await db
      .collection('rag_workspaces')
      .where('enterpriseWorkspaceId', '==', enterpriseWorkspaceId)
      .select()
      .limit(30)
      .get();
    const wsIds = wsSnap.docs.map((d) => d.id);
    if (wsIds.length === 0) {
      return NextResponse.json({ unanswered: [] }, { headers: { 'Cache-Control': 'no-store' } });
    }
    const snap = await db
      .collection('rag_unanswered')
      .where('workspaceId', 'in', wsIds.slice(0, 30))
      .limit(100)
      .get();
    docs = [...snap.docs].sort((a, b) => {
      const ta = a.data().createdAt?.toMillis?.() ?? 0;
      const tb = b.data().createdAt?.toMillis?.() ?? 0;
      return tb - ta;
    });
  } else {
    const snap = await db
      .collection('rag_unanswered')
      .where('userId', '==', auth.user.uid)
      .limit(100)
      .get();
    docs = [...snap.docs].sort((a, b) => {
      const ta = a.data().createdAt?.toMillis?.() ?? 0;
      const tb = b.data().createdAt?.toMillis?.() ?? 0;
      return tb - ta;
    });
  }

  const unanswered = docs.map((doc) => {
    const data = doc.data();
    return {
      id: doc.id,
      widgetId: typeof data.widgetId === 'string' ? data.widgetId : '',
      question: typeof data.question === 'string' ? data.question : '',
      verificationStatus:
        typeof data.verificationStatus === 'string' ? data.verificationStatus : 'unverified',
      createdAt: data.createdAt?.toDate?.()?.toISOString?.() ?? null,
    };
  });

  return NextResponse.json({ unanswered }, { headers: { 'Cache-Control': 'no-store' } });
}
