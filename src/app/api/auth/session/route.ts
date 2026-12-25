import { NextResponse } from 'next/server';
import { z } from 'zod';
import { TIER_QUOTAS } from '@/data/quotas';
import {
  SESSION_COOKIE_NAME,
  SESSION_MAX_AGE_MS,
  ensureUserProfile,
  getOptionalAuthUser,
} from '@/lib/auth/session';
import { getAdminAuth, getAdminDb, isFirebaseAdminConfigured } from '@/lib/firebase/admin';
import { forbiddenOriginResponse, isAllowedOrigin, readJsonWithLimit } from '@/lib/security/http';
import { getRateLimitCount, getUtcDayBucket } from '@/lib/security/rateLimit';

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
  const user = await getOptionalAuthUser(req);
  if (!user) {
    return NextResponse.json(
      { user: null, quotas: null },
      { headers: { 'Cache-Control': 'no-store' } }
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
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function POST(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
  if (!isFirebaseAdminConfigured()) {
    return NextResponse.json(
      { error: 'Authentication service is not configured yet.' },
      { status: 503 }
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
    const res = NextResponse.json({ user: profile }, { headers: { 'Cache-Control': 'no-store' } });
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
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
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
