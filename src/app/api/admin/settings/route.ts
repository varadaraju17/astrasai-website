import { FieldValue } from 'firebase-admin/firestore';
import { NextResponse } from 'next/server';
import { requireActiveUser } from '@/lib/auth/authorize';
import { resolveAccountRole } from '@/lib/auth/adminRole';
import { getAdminDb } from '@/lib/firebase/admin';
import {
  forbiddenOriginResponse,
  isAllowedOrigin,
  rateLimitedResponse,
  readJsonWithLimit,
} from '@/lib/security/http';
import { checkRateLimit } from '@/lib/security/rateLimit';
import {
  getSystemSettings,
  logAdminAction,
  resetSystemSettingsCache,
  settingsPatchSchema,
} from '@/lib/system/settings';

export const runtime = 'nodejs';

const unavailable = () =>
  NextResponse.json({ error: 'System settings unavailable.' }, { status: 503 });

export async function GET(req: Request) {
  const authorization = await requireActiveUser(req, 'admin');
  if (authorization.response) return authorization.response;

  const limit = await checkRateLimit('admin-settings-get', authorization.user.uid, 30, 60);
  if (!limit.ok) {
    return rateLimitedResponse('Too many requests. Please slow down.', limit.retryAfter);
  }
  try {
    const settings = await getSystemSettings();
    return NextResponse.json({ settings }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return unavailable();
  }
}

export async function PATCH(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
  const authorization = await requireActiveUser(req, 'admin');
  if (authorization.response) return authorization.response;
  const { user: admin } = authorization;

  const limit = await checkRateLimit('admin-settings-patch', admin.uid, 20, 60);
  if (!limit.ok) {
    return rateLimitedResponse('Too many settings updates. Please slow down.', limit.retryAfter);
  }

  const bodyResult = await readJsonWithLimit(req, 8 * 1024);
  if (!bodyResult.ok) return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });

  const parsed = settingsPatchSchema.safeParse(bodyResult.data);
  if (!parsed.success)
    return NextResponse.json({ error: 'Invalid settings payload.' }, { status: 400 });

  const db = getAdminDb();
  if (!db) return NextResponse.json({ error: 'Database unavailable.' }, { status: 503 });

  try {
    const updated = await db.runTransaction(async (transaction) => {
      const actor = (await transaction.get(db.collection('users').doc(admin.uid))).data();
      if (
        !actor ||
        actor.disabled === true ||
        actor.deletionPending === true ||
        resolveAccountRole(actor, admin.email) !== 'admin'
      )
        return false;
      if (Object.keys(parsed.data).length) {
        transaction.set(
          db.collection('system_settings').doc('global'),
          {
            ...parsed.data,
            updatedAt: FieldValue.serverTimestamp(),
            updatedBy: admin.email,
          },
          { merge: true }
        );
      }
      return true;
    });
    if (!updated) return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });
    resetSystemSettingsCache();
  } catch {
    return unavailable();
  }

  await logAdminAction({
    actorUid: admin.uid,
    actorEmail: admin.email,
    action: 'settings_updated',
    target: 'system_settings/global',
    details: Object.keys(parsed.data).join(', '),
  });

  try {
    return NextResponse.json({ settings: await getSystemSettings() });
  } catch {
    return unavailable();
  }
}
