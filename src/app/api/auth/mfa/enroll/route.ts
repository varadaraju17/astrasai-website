import { NextResponse } from 'next/server';
import { requireActiveUser } from '@/lib/auth/authorize';
import { startMfaEnrollment } from '@/lib/auth/mfaStore';
import { forbiddenOriginResponse, isAllowedOrigin, rateLimitedResponse } from '@/lib/security/http';
import { checkRateLimit } from '@/lib/security/rateLimit';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
  const auth = await requireActiveUser(req);
  if ('response' in auth) return auth.response;

  const limit = await checkRateLimit('mfa-enroll', auth.user.uid, 10, 900, req.signal, {
    failClosed: true,
  });
  if (!limit.ok) {
    return rateLimitedResponse('Too many 2FA setup attempts. Please wait.', limit.retryAfter);
  }

  try {
    const started = await startMfaEnrollment(auth.user.uid, auth.user.email || auth.user.uid);
    if (!started.ok) {
      return NextResponse.json({ error: started.error }, { status: 503 });
    }
    return NextResponse.json(
      {
        secret: started.secret,
        otpAuthUri: started.otpAuthUri,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch {
    return NextResponse.json({ error: 'Could not start 2FA enrollment.' }, { status: 500 });
  }
}
