import { NextResponse } from 'next/server';
import { z } from 'zod';
import { TIER_QUOTAS } from '@/data/quotas';
import { MFA_COOKIE_NAME } from '@/lib/auth/mfaStore';
import {
  SESSION_COOKIE_NAME,
  SESSION_MAX_AGE_MS,
  ensureUserProfile,
  getOptionalAuthUser,
} from '@/lib/auth/session';
import { getAdminAuth, getAdminDb, isFirebaseAdminConfigured } from '@/lib/firebase/admin';
import {
  forbiddenOriginResponse,
  getClientIp,
  getRequestId,
  isAllowedOrigin,
  rateLimitedResponse,
  readJsonWithLimit,
} from '@/lib/security/http';
import { checkRateLimit, getRateLimitCount, getUtcDayBucket } from '@/lib/security/rateLimit';

export const runtime = 'nodejs';

const profileExtrasSchema = z.object({
  displayName: z.string().trim().min(1).max(120).optional(),
  phone: z.string().trim().max(30).optional(),
  company: z.string().trim().max(120).optional(),
  useCase: z.string().trim().max(60).optional(),
  industry: z.string().trim().max(80).optional(),
});

const sessionSchema = z.object({
  idToken: z.string().trim().min(20).max(8000),
  profile: profileExtrasSchema.optional(),
});

export async function GET(req: Request) {
  const requestId = getRequestId(req);
  const ipLimit = await checkRateLimit('auth-session-get', getClientIp(req), 60, 60);
  if (!ipLimit.ok) {
    const res = rateLimitedResponse(
      'Too many session checks. Please slow down.',
      ipLimit.retryAfter
    );
    res.headers.set('X-Request-Id', requestId);
    return res;
  }

  const user = await getOptionalAuthUser(req);
  if (!user) {
    return NextResponse.json(
      { user: null, quotas: null },
      { headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  const day = getUtcDayBucket();
  const tierConfig = TIER_QUOTAS[user.tier];
  const [askUsed, previewsUsed] = await Promise.all([
    getRateLimitCount(`ask-day:${day}`, user.uid),
    getRateLimitCount(`demo-day:${day}`, user.uid),
  ]);

  let savedPreviewsCount = 0;
  const db = getAdminDb();
  if (db) {
    try {
      const snap = await db
        .collection('saved_previews')
        .where('userId', '==', user.uid)
        .count()
        .get();
      savedPreviewsCount = snap.data().count;
    } catch {
      savedPreviewsCount = 0;
    }
  }

  return NextResponse.json(
    {
      user: {
        uid: user.uid,
        email: user.email,
        displayName: user.displayName,
        photoURL: user.photoURL,
        phone: user.phone,
        company: user.company,
        useCase: user.useCase,
        industry: user.industry,
        onboardingCompleted: user.onboardingCompleted,
        disabled: user.disabled,
        role: user.role,
        plan: user.plan,
        tier: user.tier,
      },
      quotas: {
        tier: user.tier,
        tierLabel: tierConfig.label,
        askUsed,
        askLimit: tierConfig.askPerDay,
        previewsUsed,
        previewsLimit: tierConfig.previewsPerDay,
        savedPreviewsCount,
        savedPreviewsLimit: tierConfig.savedPreviewsMax,
      },
    },
    { headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
  );
}

export async function POST(req: Request) {
  const requestId = getRequestId(req);
  if (!isAllowedOrigin(req)) {
    const res = forbiddenOriginResponse();
    res.headers.set('X-Request-Id', requestId);
    return res;
  }
  const ipLimit = await checkRateLimit('auth-session-post', getClientIp(req), 20, 60);
  if (!ipLimit.ok) {
    const res = rateLimitedResponse(
      'Too many sign-in attempts. Please wait a minute.',
      ipLimit.retryAfter
    );
    res.headers.set('X-Request-Id', requestId);
    return res;
  }
  if (!isFirebaseAdminConfigured()) {
    return NextResponse.json(
      { error: 'Authentication service is not configured yet.' },
      { status: 503, headers: { 'X-Request-Id': requestId } }
    );
  }

  const bodyResult = await readJsonWithLimit(req, 16 * 1024);
  if (!bodyResult.ok) {
    return NextResponse.json({ error: 'Invalid session request.' }, { status: 400 });
  }

  const parsed = sessionSchema.safeParse(bodyResult.data);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Missing or invalid ID token.' }, { status: 400 });
  }

  const adminAuth = getAdminAuth();
  if (!adminAuth) {
    return NextResponse.json({ error: 'Auth unavailable.' }, { status: 503 });
  }

  try {
    const decoded = await adminAuth.verifyIdToken(parsed.data.idToken, true);
    const authTimeSeconds = typeof decoded.auth_time === 'number' ? decoded.auth_time : 0;
    if (Date.now() / 1000 - authTimeSeconds > 300) {
      return NextResponse.json(
        { error: 'Please sign in again to create a fresh session.' },
        { status: 401 }
      );
    }

    const profile = await ensureUserProfile(decoded, parsed.data.profile);

    if (profile.disabled && !profile.deletionPending) {
      return NextResponse.json(
        { error: 'This account has been suspended. Please contact services@astrasai.in.' },
        { status: 403 }
      );
    }

    const sessionCookie = await adminAuth.createSessionCookie(parsed.data.idToken, {
      expiresIn: SESSION_MAX_AGE_MS,
    });
    const res = NextResponse.json(
      { user: profile },
      { headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
    res.cookies.set({
      name: SESSION_COOKIE_NAME,
      value: sessionCookie,
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: Math.floor(SESSION_MAX_AGE_MS / 1000),
    });
    return res;
  } catch (err) {
    const code =
      err && typeof err === 'object' && 'code' in err && typeof err.code === 'string'
        ? err.code
        : 'unknown';
    console.warn(`[auth/session] POST failed (code=${code})`);
    return NextResponse.json({ error: 'Could not verify sign-in token.' }, { status: 401 });
  }
}

export async function DELETE(req: Request) {
  const requestId = getRequestId(req);
  if (!isAllowedOrigin(req)) {
    const res = forbiddenOriginResponse();
    res.headers.set('X-Request-Id', requestId);
    return res;
  }
  const ipLimit = await checkRateLimit('auth-session-del', getClientIp(req), 20, 60);
  if (!ipLimit.ok) {
    const res = rateLimitedResponse(
      'Too many sign-out requests. Please wait a minute.',
      ipLimit.retryAfter
    );
    res.headers.set('X-Request-Id', requestId);
    return res;
  }
  const cookieHeader = req.headers.get('cookie') || '';
  let sessionCookie: string | null = null;
  for (const part of cookieHeader.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    if (part.slice(0, eq).trim() === SESSION_COOKIE_NAME) {
      try {
        sessionCookie = decodeURIComponent(part.slice(eq + 1).trim());
      } catch {
        sessionCookie = null;
      }
      break;
    }
  }
  const adminAuth = getAdminAuth();
  if (sessionCookie && adminAuth) {
    try {
      const decoded = await adminAuth.verifySessionCookie(sessionCookie, true);
      if (typeof adminAuth.revokeRefreshTokens === 'function') {
        await adminAuth.revokeRefreshTokens(decoded.uid);
      }
    } catch {
      // Best-effort revocation; always clear the cookie on sign-out.
    }
  }
  const res = NextResponse.json({ ok: true }, { headers: { 'X-Request-Id': requestId } });
  res.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: '',
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
  res.cookies.set({
    name: MFA_COOKIE_NAME,
    value: '',
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
  return res;
}
