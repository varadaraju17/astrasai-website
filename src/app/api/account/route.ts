import { NextResponse } from 'next/server';
import {
  AccountOwnsWorkspaceError,
  LastAdminDeletionError,
  deleteAccount,
} from '@/lib/account/deletion';
import { SESSION_COOKIE_NAME } from '@/lib/auth/session';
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
  const db = getAdminDb();
  const adminAuth = getAdminAuth();
  if (!db || !adminAuth) {
    return NextResponse.json({ error: 'Account deletion unavailable.' }, { status: 503 });
  }

  // Verify the same fresh Firebase identity on initial requests and deletion retries.
  const reauthError = () =>
    NextResponse.json(
      { error: 'For your security, please sign in again before deleting your account.' },
      { status: 401, headers: { 'Cache-Control': 'no-store' } }
    );
  let uid: string;
  try {
    const authorization = req.headers.get('authorization') ?? '';
    const cookie = readSessionCookie(req.headers.get('cookie'));
    const decoded = authorization.startsWith('Bearer ')
      ? await adminAuth.verifyIdToken(authorization.slice(7).trim(), true)
      : cookie
        ? await adminAuth.verifySessionCookie(cookie, true)
        : null;
    if (
      !decoded?.uid ||
      typeof decoded.auth_time !== 'number' ||
      Date.now() / 1000 - decoded.auth_time > MAX_REAUTH_AGE_SECONDS
    ) {
      return reauthError();
    }
    uid = decoded.uid;
  } catch {
    return reauthError();
  }

  const limit = await checkRateLimit('account-delete', uid, 3, 3600);
  if (!limit.ok) {
    return rateLimitedResponse(
      'Too many deletion attempts. Please try again later.',
      limit.retryAfter
    );
  }

  try {
    await deleteAccount(db, adminAuth, uid);
  } catch (error) {
    if (error instanceof AccountOwnsWorkspaceError) {
      return NextResponse.json(
        {
          error:
            'Resolve ownership of your workspaces and organizations before deleting your account.',
        },
        { status: 409, headers: { 'Cache-Control': 'no-store' } }
      );
    }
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
