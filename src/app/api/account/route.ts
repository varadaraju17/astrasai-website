import { NextResponse } from 'next/server';
import { SESSION_COOKIE_NAME, getOptionalAuthUser } from '@/lib/auth/session';
import { getAdminAuth, getAdminDb } from '@/lib/firebase/admin';
import { forbiddenOriginResponse, isAllowedOrigin } from '@/lib/security/http';

export const runtime = 'nodejs';

export async function DELETE(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
  const user = await getOptionalAuthUser(req);
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });

  const db = getAdminDb();
  const adminAuth = getAdminAuth();
  if (!db || !adminAuth) {
    return NextResponse.json({ error: 'Account deletion unavailable.' }, { status: 503 });
  }

  // Delete all user-owned saved previews in a bounded batch loop
  while (true) {
    const snap = await db.collection('saved_previews').where('userId', '==', user.uid).limit(100).get();
    if (snap.empty) break;
    const batch = db.batch();
    snap.docs.forEach((doc) => batch.delete(doc.ref));
    await batch.commit();
  }

  await db.collection('users').doc(user.uid).delete();
  await adminAuth.deleteUser(user.uid);

  const res = NextResponse.json({ ok: true });
  res.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: '',
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
  return res;
}
