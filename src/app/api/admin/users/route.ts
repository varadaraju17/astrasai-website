import { FieldValue } from 'firebase-admin/firestore';
import * as Sentry from '@sentry/nextjs';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireActiveUser } from '@/lib/auth/authorize';
import { isBootstrapAdmin, resolveAccountRole } from '@/lib/auth/adminRole';
import { getAdminAuth, getAdminDb } from '@/lib/firebase/admin';
import {
  forbiddenOriginResponse,
  isAllowedOrigin,
  rateLimitedResponse,
  readJsonWithLimit,
} from '@/lib/security/http';
import { checkRateLimit } from '@/lib/security/rateLimit';
import { logAdminAction } from '@/lib/system/settings';

export const runtime = 'nodejs';

const updateUserSchema = z.object({
  uid: z
    .string()
    .trim()
    .min(1)
    .max(128)
    .refine((uid) => !uid.includes('/')),
  role: z.enum(['user', 'client', 'admin']).optional(),
  plan: z.enum(['free', 'pro']).optional(),
  disabled: z.boolean().optional(),
});

export async function GET(req: Request) {
  const authorization = await requireActiveUser(req, 'admin');
  if (authorization.response) return authorization.response;

  const limit = await checkRateLimit('admin-users-get', authorization.user.uid, 30, 60);
  if (!limit.ok) {
    return rateLimitedResponse('Too many requests. Please slow down.', limit.retryAfter);
  }

  const db = getAdminDb();
  if (!db) return NextResponse.json({ error: 'Database unavailable.' }, { status: 503 });

  let snap;
  try {
    snap = await db.collection('users').orderBy('createdAt', 'desc').limit(200).get();
  } catch {
    return NextResponse.json({ error: 'Could not load users.' }, { status: 503 });
  }
  const candidates = snap.docs.filter((doc) => {
    const email = doc.get('email');
    return (
      doc.get('role') === 'admin' ||
      isBootstrapAdmin(typeof email === 'string' ? email.trim().toLowerCase() : null)
    );
  });
  const verifiedEmails = new Map<string, string>();
  const auth = getAdminAuth();
  try {
    if (auth && candidates.length) {
      for (let index = 0; index < candidates.length; index += 100) {
        const results = await auth.getUsers(
          candidates.slice(index, index + 100).map((doc) => ({ uid: doc.id }))
        );
        for (const user of results.users) {
          if (user.email && user.emailVerified && !user.disabled) {
            verifiedEmails.set(user.uid, user.email.trim().toLowerCase());
          }
        }
      }
    }
  } catch {
    return NextResponse.json({ error: 'Could not verify Admin assignments.' }, { status: 503 });
  }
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
        adminGrant?: string;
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
        role: resolveAccountRole(d, verifiedEmails.get(doc.id) ?? null),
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

  const limit = await checkRateLimit('admin-users-patch', admin.uid, 30, 60);
  if (!limit.ok) {
    return rateLimitedResponse('Too many user updates. Please slow down.', limit.retryAfter);
  }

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
  const auth = getAdminAuth();
  if (role === 'admin') {
    if (!auth) return NextResponse.json({ error: 'Authentication unavailable.' }, { status: 503 });
    try {
      const target = await auth.getUser(uid);
      if (!target.emailVerified || !target.email || target.disabled) {
        return NextResponse.json(
          { error: 'Admin access requires a verified, active identity.' },
          { status: 400 }
        );
      }
    } catch (error) {
      const notFound =
        error instanceof Error && 'code' in error && error.code === 'auth/user-not-found';
      return NextResponse.json(
        { error: notFound ? 'User not found.' : 'Authentication unavailable.' },
        { status: notFound ? 404 : 503 }
      );
    }
  }

  const updates: Record<string, unknown> = { updatedAt: FieldValue.serverTimestamp() };
  const changes: string[] = [];
  if (role !== undefined) {
    updates.role = role;
    updates.adminGrant = role === 'admin' ? 'explicit' : 'revoked';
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

  let result:
    { status: 403 } | { status: 404 } | { status: 409 } | { status: 200; targetEmail: string };
  try {
    result = await db.runTransaction(async (transaction) => {
      const actorRef = db.collection('users').doc(admin.uid);
      const [actor, existing] = await transaction.getAll(actorRef, ref);
      const actorData = actor.data();
      if (
        !actorData ||
        actorData.disabled === true ||
        actorData.deletionPending === true ||
        resolveAccountRole(actorData, admin.email) !== 'admin'
      )
        return { status: 403 } as const;
      if (!existing.exists || existing.get('deletionPending') === true)
        return { status: 404 } as const;
      const isCurrentlyActiveAdmin =
        existing.get('role') === 'admin' && existing.get('disabled') !== true;
      const removesAdminAccess = (role !== undefined && role !== 'admin') || disabled === true;
      if (isCurrentlyActiveAdmin && removesAdminAccess) {
        const activeAdminsSnap = await transaction.get(
          db.collection('users').where('role', '==', 'admin').where('disabled', '==', false)
        );
        const otherActiveAdmins = activeAdminsSnap.docs.filter(
          (doc) => doc.id !== uid && doc.get('deletionPending') !== true
        );
        if (otherActiveAdmins.length === 0) {
          return { status: 409 } as const;
        }
      }
      transaction.update(ref, updates);
      return {
        status: 200,
        targetEmail: (existing.get('email') as string | undefined) || uid,
      } as const;
    });
  } catch {
    return NextResponse.json({ error: 'Could not update user.' }, { status: 503 });
  }
  if (result.status !== 200) {
    return NextResponse.json(
      {
        error:
          result.status === 403
            ? 'Forbidden.'
            : result.status === 409
              ? 'Cannot demote or suspend the last active administrator account.'
              : 'User not found.',
      },
      { status: result.status }
    );
  }

  if (disabled === true || (role !== undefined && role !== 'admin')) {
    if (auth) {
      await auth.revokeRefreshTokens(uid).catch(() => {
        Sentry.captureMessage(
          'Firebase token revocation failed after an account access change.',
          'warning'
        );
      });
    }
  }

  await logAdminAction({
    actorUid: admin.uid,
    actorEmail: admin.email,
    action: 'user_updated',
    target: result.targetEmail,
    details: changes.join(', '),
  });

  return NextResponse.json({ ok: true });
}
