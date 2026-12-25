import { NextResponse } from 'next/server';
import { deleteAccount } from '@/lib/account/deletion';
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

  try {
    await deleteAccount(db, adminAuth, user.uid);
  } catch {
    return NextResponse.json(
      { error: 'Could not finish deleting your account. Please try again.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    );
  }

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
