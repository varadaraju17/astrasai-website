import { NextResponse } from 'next/server';
import { requireActiveUser } from '@/lib/auth/authorize';
import { getMfaStatus, isRequestMfaVerified } from '@/lib/auth/mfaStore';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  const auth = await requireActiveUser(req);
  if ('response' in auth) return auth.response;

  try {
    const status = await getMfaStatus(auth.user.uid);
    return NextResponse.json(
      {
        ...status,
        mfaVerified: status.enabled ? isRequestMfaVerified(req, auth.user.uid) : true,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch {
    return NextResponse.json({ error: 'Unable to load 2FA status.' }, { status: 503 });
  }
}
