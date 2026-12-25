import { FieldValue } from 'firebase-admin/firestore';
import * as Sentry from '@sentry/nextjs';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireActiveUser } from '@/lib/auth/authorize';
import { getAdminAuth, getAdminDb } from '@/lib/firebase/admin';
import { forbiddenOriginResponse, isAllowedOrigin, readJsonWithLimit } from '@/lib/security/http';
import { logAdminAction } from '@/lib/system/settings';

export const runtime = 'nodejs';

const updateUserSchema = z.object({
  uid: z.string().trim().min(1).max(128),
  role: z.enum(['user', 'client', 'admin']).optional(),
  plan: z.enum(['free', 'pro']).optional(),
  disabled: z.boolean().optional(),
});

export async function GET(req: Request) {
  const authorization = await requireActiveUser(req, 'admin');
  if (authorization.response) return authorization.response;

  const db = getAdminDb();
  if (!db) return NextResponse.json({ error: 'Database unavailable.' }, { status: 503 });

  const snap = await db.collection('users').limit(200).get();
  const users = snap.docs
    .map((doc) => {
      const d = doc.data() as {
        uid?: string;
        email?: string;
        displayName?: string;
        photoURL?: string;
        phone?: string;
        company?: string;
        useCase?: string;
        industry?: string;
        role?: 'user' | 'client' | 'admin';
        plan?: 'free' | 'pro';
        disabled?: boolean;
        createdAt?: { toDate?: () => Date };
        lastSeenAt?: { toDate?: () => Date };
      };
      const created = d.createdAt?.toDate ? d.createdAt.toDate() : new Date(0);
      const lastSeen = d.lastSeenAt?.toDate ? d.lastSeenAt.toDate() : created;
      return {
        uid: d.uid || doc.id,
        email: d.email || '',
        displayName: d.displayName || '',
        photoURL: d.photoURL || '',
        phone: d.phone || '',
        company: d.company || '',
        useCase: d.useCase || '',
        industry: d.industry || '',
        role: d.role === 'admin' || d.role === 'client' ? d.role : 'user',
        plan: d.plan === 'pro' ? 'pro' : 'free',
        disabled: Boolean(d.disabled),
        createdAt: created.toISOString(),
        lastSeenAt: lastSeen.toISOString(),
        sortMs: created.getTime(),
      };
    })
    .sort((a, b) => b.sortMs - a.sortMs)
    .map(({ sortMs: _omit, ...rest }) => rest);

  return NextResponse.json({ users }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function PATCH(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
  const authorization = await requireActiveUser(req, 'admin');
  if (authorization.response) return authorization.response;
  const { user: admin } = authorization;

  const bodyResult = await readJsonWithLimit(req, 8 * 1024);
  if (!bodyResult.ok) return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });

  const parsed = updateUserSchema.safeParse(bodyResult.data);
  if (!parsed.success)
    return NextResponse.json({ error: 'Invalid update payload.' }, { status: 400 });

  const { uid, role, plan, disabled } = parsed.data;
  if (uid === admin.uid && role && role !== 'admin') {
    return NextResponse.json({ error: 'Admins cannot demote themselves.' }, { status: 400 });
  }
  if (uid === admin.uid && disabled === true) {
    return NextResponse.json(
      { error: 'Admins cannot suspend their own account.' },
      { status: 400 }
    );
  }

  const db = getAdminDb();
  if (!db) return NextResponse.json({ error: 'Database unavailable.' }, { status: 503 });

  const ref = db.collection('users').doc(uid);
  const existing = await ref.get();
  if (!existing.exists) return NextResponse.json({ error: 'User not found.' }, { status: 404 });

  const updates: Record<string, unknown> = { updatedAt: FieldValue.serverTimestamp() };
  const changes: string[] = [];
  if (role !== undefined) {
    updates.role = role;
    changes.push(`role=${role}`);
  }
  if (plan !== undefined) {
    updates.plan = plan;
    changes.push(`plan=${plan}`);
  }
  if (disabled !== undefined) {
    updates.disabled = disabled;
    changes.push(`disabled=${String(disabled)}`);
  }
  if (changes.length === 0) return NextResponse.json({ ok: true });

  await ref.update(updates);

  if (disabled === true) {
    const adminAuth = getAdminAuth();
    if (adminAuth) {
      await adminAuth.revokeRefreshTokens(uid).catch(() => {
        Sentry.captureMessage(
          'Firebase token revocation failed for a suspended account.',
          'warning'
        );
      });
    }
  }

  const targetEmail = (existing.data() as { email?: string }).email || uid;
  await logAdminAction({
    actorUid: admin.uid,
    actorEmail: admin.email,
    action: 'user_updated',
    target: targetEmail,
    details: changes.join(', '),
  });

  return NextResponse.json({ ok: true });
}
