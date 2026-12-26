import { NextResponse } from 'next/server';
import { LastAdminDeletionError, deleteAccount } from '@/lib/account/deletion';
import { SESSION_COOKIE_NAME, getOptionalAuthUser } from '@/lib/auth/session';
import { getAdminAuth, getAdminDb } from '@/lib/firebase/admin';
import { forbiddenOriginResponse, isAllowedOrigin, rateLimitedResponse } from '@/lib/security/http';
import { checkRateLimit } from '@/lib/security/rateLimit';

export const runtime = 'nodejs';
const MAX_REAUTH_AGE_SECONDS = 300;

function readSessionCookie(cookieHeader: string | null): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    if (part.slice(0, eq).trim() === SESSION_COOKIE_NAME) {
      try {
        return decodeURIComponent(part.slice(eq + 1).trim());
      } catch {
        return null;
      }
    }
  }
  return null;
}

export async function DELETE(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
  const user = await getOptionalAuthUser(req);
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });

  const limit = await checkRateLimit('account-delete', user.uid, 3, 3600);
  if (!limit.ok) {
    return rateLimitedResponse(
      'Too many deletion attempts. Please try again later.',
      limit.retryAfter
    );
  }

  const db = getAdminDb();
  const adminAuth = getAdminAuth();
  if (!db || !adminAuth) {
    return NextResponse.json({ error: 'Account deletion unavailable.' }, { status: 503 });
  }

  // Require recent authentication (<= 5 minutes) before irreversible account deletion.
  let authTimeSeconds = 0;
  try {
    const authHeader = req.headers.get('authorization') || '';
    if (authHeader.startsWith('Bearer ')) {
      const idToken = authHeader.slice(7).trim();
      const decoded = await adminAuth.verifyIdToken(idToken, true);
      authTimeSeconds = typeof decoded.auth_time === 'number' ? decoded.auth_time : 0;
    } else {
      const cookie = readSessionCookie(req.headers.get('cookie'));
      if (cookie) {
        const decoded = await adminAuth.verifySessionCookie(cookie, true);
        authTimeSeconds = typeof decoded.auth_time === 'number' ? decoded.auth_time : 0;
      }
    }
  } catch {
    return NextResponse.json(
      { error: 'For your security, please sign in again before deleting your account.' },
      { status: 401, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  if (!authTimeSeconds || Date.now() / 1000 - authTimeSeconds > MAX_REAUTH_AGE_SECONDS) {
    return NextResponse.json(
      { error: 'For your security, please sign in again before deleting your account.' },
      { status: 401, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  try {
    await deleteAccount(db, adminAuth, user.uid);
  } catch (error) {
    if (error instanceof LastAdminDeletionError) {
      return NextResponse.json(
        { error: 'Cannot delete the last administrator account. Assign another admin first.' },
        { status: 409, headers: { 'Cache-Control': 'no-store' } }
      );
    }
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
