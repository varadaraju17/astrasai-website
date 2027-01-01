import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireActiveUser } from '@/lib/auth/authorize';
import {
  createMfaVerifiedCookieValue,
  MFA_COOKIE_MAX_AGE_SECONDS,
  MFA_COOKIE_NAME,
  verifyMfaChallenge,
} from '@/lib/auth/mfaStore';
import {
  forbiddenOriginResponse,
  getClientIp,
  isAllowedOrigin,
  payloadTooLargeResponse,
  rateLimitedResponse,
  readJsonWithLimit,
} from '@/lib/security/http';
import { checkRateLimit } from '@/lib/security/rateLimit';
import { getMfaEncryptionKey } from '@/lib/security/totp';

export const runtime = 'nodejs';

const verifySchema = z.object({
  code: z.string().trim().min(6).max(20),
});

export async function POST(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
  const auth = await requireActiveUser(req);
  if ('response' in auth) return auth.response;

  const limit = await checkRateLimit(
    'mfa-verify',
    `${auth.user.uid}:${getClientIp(req)}`,
    5,
    900,
    req.signal,
    { failClosed: true }
  );
  if (!limit.ok) {
    return rateLimitedResponse('Too many 2FA attempts. Please wait 15 minutes.', limit.retryAfter);
  }

  const body = await readJsonWithLimit(req, 1024);
  if (!body.ok) {
    return body.reason === 'too_large'
      ? payloadTooLargeResponse()
      : NextResponse.json({ error: 'Invalid request payload.' }, { status: 400 });
  }
  const parsed = verifySchema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Enter a 6-digit authenticator code or recovery code.' },
      { status: 400 }
    );
  }

  const verified = await verifyMfaChallenge(auth.user.uid, parsed.data.code);
  if (!verified.ok) {
    return NextResponse.json({ error: verified.error }, { status: verified.status });
  }

  const response = NextResponse.json(
    {
      ok: true,
      mfaVerified: true,
      method: verified.method,
      remainingRecoveryCodes: verified.remainingRecoveryCodes,
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
  const encKey = getMfaEncryptionKey();
  if (encKey) {
    response.cookies.set(MFA_COOKIE_NAME, createMfaVerifiedCookieValue(auth.user.uid, encKey), {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: MFA_COOKIE_MAX_AGE_SECONDS,
    });
  }
  return response;
}
