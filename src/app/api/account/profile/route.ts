import { FieldValue } from 'firebase-admin/firestore';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireActiveUser } from '@/lib/auth/authorize';
import { getAdminDb } from '@/lib/firebase/admin';
import {
  forbiddenOriginResponse,
  isAllowedOrigin,
  rateLimitedResponse,
  readJsonWithLimit,
} from '@/lib/security/http';
import { checkRateLimit } from '@/lib/security/rateLimit';

export const runtime = 'nodejs';

const updateProfileSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(2, 'Please enter at least 2 characters for your name.')
    .max(120),
  phone: z.string().trim().max(30).optional().default(''),
  company: z.string().trim().max(120).optional().default(''),
  useCase: z.string().trim().max(60).optional().default(''),
  industry: z.string().trim().max(80).optional().default(''),
});

export async function PATCH(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
  const authorization = await requireActiveUser(req);
  if (authorization.response) return authorization.response;
  const { user } = authorization;

  const limit = await checkRateLimit('account-profile', user.uid, 15, 60);
  if (!limit.ok) {
    return rateLimitedResponse('Too many profile updates. Please wait a minute.', limit.retryAfter);
  }

  const bodyResult = await readJsonWithLimit(req, 8 * 1024);
  if (!bodyResult.ok) {
    return NextResponse.json({ error: 'Invalid profile payload.' }, { status: 400 });
  }

  const parsed = updateProfileSchema.safeParse(bodyResult.data);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid profile fields.' },
      { status: 400 }
    );
  }

  const db = getAdminDb();
  if (!db) return NextResponse.json({ error: 'Database unavailable.' }, { status: 503 });

  try {
    await db.collection('users').doc(user.uid).update({
      displayName: parsed.data.displayName,
      phone: parsed.data.phone,
      company: parsed.data.company,
      useCase: parsed.data.useCase,
      industry: parsed.data.industry,
      onboardingCompleted: true,
      updatedAt: FieldValue.serverTimestamp(),
    });
  } catch {
    return NextResponse.json({ error: 'Could not update profile.' }, { status: 503 });
  }

  return NextResponse.json({ ok: true });
}
