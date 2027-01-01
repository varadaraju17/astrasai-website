import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireActiveUser } from '@/lib/auth/authorize';
import { regenerateMfaRecoveryCodes } from '@/lib/auth/mfaStore';
import {
  forbiddenOriginResponse,
  isAllowedOrigin,
  payloadTooLargeResponse,
  rateLimitedResponse,
  readJsonWithLimit,
} from '@/lib/security/http';
import { checkRateLimit } from '@/lib/security/rateLimit';

export const runtime = 'nodejs';

const regenSchema = z.object({
  code: z.string().trim().min(6).max(16),
});

export async function POST(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
  const auth = await requireActiveUser(req);
  if ('response' in auth) return auth.response;

  const limit = await checkRateLimit('mfa-regen', auth.user.uid, 5, 900, req.signal, {
    failClosed: true,
  });
  if (!limit.ok) {
    return rateLimitedResponse('Too many attempts. Please wait 15 minutes.', limit.retryAfter);
  }

  const body = await readJsonWithLimit(req, 1024);
  if (!body.ok) {
    return body.reason === 'too_large'
      ? payloadTooLargeResponse()
      : NextResponse.json({ error: 'Invalid request payload.' }, { status: 400 });
  }
  const parsed = regenSchema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Enter a valid 6-digit authenticator code.' },
      { status: 400 }
    );
  }

  const res = await regenerateMfaRecoveryCodes(auth.user.uid, parsed.data.code);
  if (!res.ok) {
    return NextResponse.json({ error: res.error }, { status: res.status });
  }

  return NextResponse.json(
    { ok: true, recoveryCodes: res.recoveryCodes },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
