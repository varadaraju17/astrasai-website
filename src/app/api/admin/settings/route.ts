import { FieldValue } from 'firebase-admin/firestore';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireActiveUser } from '@/lib/auth/authorize';
import { getAdminDb } from '@/lib/firebase/admin';
import { forbiddenOriginResponse, isAllowedOrigin, readJsonWithLimit } from '@/lib/security/http';
import {
  getSystemSettings,
  invalidateSystemSettingsCache,
  logAdminAction,
} from '@/lib/system/settings';

export const runtime = 'nodejs';

const settingsSchema = z.object({
  demoEnabled: z.boolean().optional(),
  askEnabled: z.boolean().optional(),
  maintenanceMessage: z.string().trim().max(240).optional(),
  demoDailyLimit: z.number().int().min(1).max(100_000).optional(),
  askDailyLimit: z.number().int().min(1).max(500_000).optional(),
});

export async function GET(req: Request) {
  const authorization = await requireActiveUser(req, 'admin');
  if (authorization.response) return authorization.response;
  const settings = await getSystemSettings();
  return NextResponse.json({ settings }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function PATCH(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
  const authorization = await requireActiveUser(req, 'admin');
  if (authorization.response) return authorization.response;
  const { user: admin } = authorization;

  const bodyResult = await readJsonWithLimit(req, 8 * 1024);
  if (!bodyResult.ok) return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });

  const parsed = settingsSchema.safeParse(bodyResult.data);
  if (!parsed.success)
    return NextResponse.json({ error: 'Invalid settings payload.' }, { status: 400 });

  const db = getAdminDb();
  if (!db) return NextResponse.json({ error: 'Database unavailable.' }, { status: 503 });

  const current = await getSystemSettings();
  const next = {
    demoEnabled: parsed.data.demoEnabled ?? current.demoEnabled,
    askEnabled: parsed.data.askEnabled ?? current.askEnabled,
    maintenanceMessage: parsed.data.maintenanceMessage ?? current.maintenanceMessage,
    demoDailyLimit: parsed.data.demoDailyLimit ?? current.demoDailyLimit,
    askDailyLimit: parsed.data.askDailyLimit ?? current.askDailyLimit,
    updatedAt: FieldValue.serverTimestamp(),
    updatedBy: admin.email,
  };

  await db.collection('system_settings').doc('global').set(next, { merge: true });
  invalidateSystemSettingsCache();

  await logAdminAction({
    actorUid: admin.uid,
    actorEmail: admin.email,
    action: 'settings_updated',
    target: 'system_settings/global',
    details: `demo=${String(next.demoEnabled)}, ask=${String(next.askEnabled)}, demoCap=${next.demoDailyLimit}, askCap=${next.askDailyLimit}`,
  });

  const updated = await getSystemSettings();
  return NextResponse.json({ settings: updated });
}
