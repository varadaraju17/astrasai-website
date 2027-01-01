import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireActiveUser } from '@/lib/auth/authorize';
import {
  confirmMfaEnrollment,
  createMfaVerifiedCookieValue,
  MFA_COOKIE_MAX_AGE_SECONDS,
  MFA_COOKIE_NAME,
} from '@/lib/auth/mfaStore';
import {
  forbiddenOriginResponse,
  isAllowedOrigin,
  payloadTooLargeResponse,
  rateLimitedResponse,
  readJsonWithLimit,
} from '@/lib/security/http';
import { checkRateLimit } from '@/lib/security/rateLimit';
import { getMfaEncryptionKey } from '@/lib/security/totp';

export const runtime = 'nodejs';

const confirmSchema = z.object({
  code: z.string().trim().min(6).max(16),
});

export async function POST(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
  const auth = await requireActiveUser(req);
  if ('response' in auth) return auth.response;

  const limit = await checkRateLimit('mfa-confirm', auth.user.uid, 5, 900, req.signal, {
    failClosed: true,
  });
  if (!limit.ok) {
    return rateLimitedResponse('Too many verification attempts. Please wait.', limit.retryAfter);
  }

  const body = await readJsonWithLimit(req, 1024);
  if (!body.ok) {
    return body.reason === 'too_large'
      ? payloadTooLargeResponse()
      : NextResponse.json({ error: 'Invalid request payload.' }, { status: 400 });
  }
  const parsed = confirmSchema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Enter a valid 6-digit code.' }, { status: 400 });
  }

  const res = await confirmMfaEnrollment(auth.user.uid, parsed.data.code);
  if (!res.ok) {
    return NextResponse.json({ error: res.error }, { status: res.status });
  }

  const response = NextResponse.json(
    { ok: true, enabled: true, recoveryCodes: res.recoveryCodes },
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
