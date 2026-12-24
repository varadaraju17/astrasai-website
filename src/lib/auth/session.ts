import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import { FieldValue } from 'firebase-admin/firestore';
import type { DecodedIdToken } from 'firebase-admin/auth';
import type { TierKey, UserPlan, UserRole } from '@/types';
import { resolveTier } from '@/data/quotas';
import { getAdminAuth, getAdminDb } from '@/lib/firebase/admin';

export const SESSION_COOKIE_NAME = '__astras_session';
export const SESSION_MAX_AGE_MS = 5 * 24 * 60 * 60 * 1000; // 5 days

export interface ProfileExtrasInput {
  displayName?: string;
  phone?: string;
  company?: string;
  useCase?: string;
  industry?: string;
  onboardingCompleted?: boolean;
}

export interface AuthenticatedUser {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  phone: string;
  company: string;
  useCase: string;
  industry: string;
  onboardingCompleted: boolean;
  disabled: boolean;
  role: UserRole;
  plan: UserPlan;
  tier: TierKey;
}

function parseAdminEmails(): Set<string> {
  const raw = process.env.ADMIN_EMAILS?.trim() || '';
  return new Set(
    raw
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
  );
}

export async function ensureUserProfile(
  decoded: DecodedIdToken,
  extras?: ProfileExtrasInput
): Promise<AuthenticatedUser> {
  const email = (decoded.email || '').trim().toLowerCase();
  const baseName = (extras?.displayName || decoded.name || email.split('@')[0] || 'Astras User').slice(
    0,
    120
  );
  const photoURL = typeof decoded.picture === 'string' ? decoded.picture.slice(0, 500) : '';
  const isBootstrappedAdmin = Boolean(email && parseAdminEmails().has(email));

  const db = getAdminDb();
  if (!db) {
    const role: UserRole = isBootstrappedAdmin ? 'admin' : 'user';
    return {
      uid: decoded.uid,
      email,
      displayName: baseName,
      photoURL,
      phone: extras?.phone || '',
      company: extras?.company || '',
      useCase: extras?.useCase || '',
      industry: extras?.industry || '',
      onboardingCompleted: Boolean(extras?.onboardingCompleted || extras?.useCase),
      disabled: false,
      role,
      plan: 'free',
      tier: resolveTier(role, 'free'),
    };
  }

  const ref = db.collection('users').doc(decoded.uid);
  const snap = await ref.get();

  if (!snap.exists) {
    const role: UserRole = isBootstrappedAdmin ? 'admin' : 'user';
    const plan: UserPlan = 'free';
    const phone = (extras?.phone || '').slice(0, 30);
    const company = (extras?.company || '').slice(0, 120);
    const useCase = (extras?.useCase || '').slice(0, 60);
    const industry = (extras?.industry || '').slice(0, 80);
    const onboardingCompleted = Boolean(useCase || company || extras?.onboardingCompleted);

    await ref.set({
      uid: decoded.uid,
      email,
      displayName: baseName,
      photoURL,
      phone,
      company,
      useCase,
      industry,
      onboardingCompleted,
      disabled: false,
      role,
      plan,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      lastSeenAt: FieldValue.serverTimestamp(),
    });
    return {
      uid: decoded.uid,
      email,
      displayName: baseName,
      photoURL,
      phone,
      company,
      useCase,
      industry,
      onboardingCompleted,
      disabled: false,
      role,
      plan,
      tier: resolveTier(role, plan),
    };
  }

  const data = snap.data() as Partial<{
    email: string;
    displayName: string;
    photoURL: string;
    phone: string;
    company: string;
    useCase: string;
    industry: string;
    onboardingCompleted: boolean;
    disabled: boolean;
    role: UserRole;
    plan: UserPlan;
  }>;

  const role: UserRole = isBootstrappedAdmin
    ? 'admin'
    : data.role === 'admin' || data.role === 'client'
      ? data.role
      : 'user';
  const plan: UserPlan = data.plan === 'pro' ? 'pro' : 'free';
  const disabled = Boolean(data.disabled) && !isBootstrappedAdmin;

  const updates: Record<string, unknown> = {
    lastSeenAt: FieldValue.serverTimestamp(),
  };
  if (extras?.displayName && extras.displayName !== data.displayName) {
    updates.displayName = extras.displayName.slice(0, 120);
  }
  if (extras?.phone && !data.phone) updates.phone = extras.phone.slice(0, 30);
  if (extras?.company && !data.company) updates.company = extras.company.slice(0, 120);
  if (extras?.useCase && !data.useCase) updates.useCase = extras.useCase.slice(0, 60);
  if (extras?.industry && !data.industry) updates.industry = extras.industry.slice(0, 80);
  if ((extras?.useCase || extras?.company) && !data.onboardingCompleted) {
    updates.onboardingCompleted = true;
  }
  if (photoURL && photoURL !== data.photoURL) updates.photoURL = photoURL;
  if (isBootstrappedAdmin && data.role !== 'admin') updates.role = 'admin';

  // Touch Firestore profile only when meaningful fields changed
  const hasRealUpdate = Object.keys(updates).length > 1;
  if (hasRealUpdate) {
    updates.updatedAt = FieldValue.serverTimestamp();
    await ref.set(updates, { merge: true });
  }

  return {
    uid: decoded.uid,
    email: data.email || email,
    displayName: (updates.displayName as string) || data.displayName || baseName,
    photoURL: (updates.photoURL as string) || data.photoURL || photoURL,
    phone: (updates.phone as string) || data.phone || '',
    company: (updates.company as string) || data.company || '',
    useCase: (updates.useCase as string) || data.useCase || '',
    industry: (updates.industry as string) || data.industry || '',
    onboardingCompleted: Boolean(updates.onboardingCompleted || data.onboardingCompleted),
    disabled,
    role,
    plan,
    tier: resolveTier(role, plan),
  };
}

function readCookieFromHeader(cookieHeader: string | null, name: string): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    const key = part.slice(0, eq).trim();
    if (key === name) {
      return decodeURIComponent(part.slice(eq + 1).trim());
    }
  }
  return null;
}

export async function getOptionalAuthUser(req: Request): Promise<AuthenticatedUser | null> {
  const adminAuth = getAdminAuth();
  if (!adminAuth) return null;

  const authHeader = req.headers.get('authorization') || '';
  if (authHeader.startsWith('Bearer ')) {
    const idToken = authHeader.slice(7).trim();
    if (idToken) {
      try {
        const decoded = await adminAuth.verifyIdToken(idToken, true);
        return await ensureUserProfile(decoded);
      } catch {
        return null;
      }
    }
  }

  const sessionCookie = readCookieFromHeader(req.headers.get('cookie'), SESSION_COOKIE_NAME);
  if (sessionCookie) {
    try {
      const decoded = await adminAuth.verifySessionCookie(sessionCookie, true);
      return await ensureUserProfile(decoded);
    } catch {
      return null;
    }
  }

  return null;
}

export async function getServerSessionUser(): Promise<AuthenticatedUser | null> {
  const adminAuth = getAdminAuth();
  if (!adminAuth) return null;
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!sessionCookie) return null;
  try {
    const decoded = await adminAuth.verifySessionCookie(sessionCookie, true);
    return await ensureUserProfile(decoded);
  } catch {
    return null;
  }
}

export function buildSignedContextHeaders(
  user: AuthenticatedUser,
  requestId: string
): Record<string, string> {
  const secret = process.env.FASTAPI_SHARED_SECRET?.trim() || '';
  const headers: Record<string, string> = {
    'X-Request-Id': requestId,
    'X-User-Id': user.uid,
    'X-User-Tier': user.tier,
  };
  if (secret) {
    headers['X-Internal-Secret'] = secret;
    const payload = `${user.uid}:${user.tier}:${requestId}`;
    headers['X-User-Signature'] = crypto
      .createHmac('sha256', secret)
      .update(payload)
      .digest('hex');
  }
  return headers;
}
