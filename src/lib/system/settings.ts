import { FieldValue } from 'firebase-admin/firestore';
import type { SystemSettings } from '@/types';
import { getAdminDb } from '@/lib/firebase/admin';

const SETTINGS_CACHE_MS = 15_000;

let cachedSettings: { data: SystemSettings; expiresAt: number } | null = null;

export function getDefaultSystemSettings(): SystemSettings {
  return {
    demoEnabled: true,
    askEnabled: true,
    maintenanceMessage: '',
    demoDailyLimit: Math.max(1, Number(process.env.DEMO_GLOBAL_DAILY_LIMIT || 200)),
    askDailyLimit: Math.max(1, Number(process.env.ASK_GLOBAL_DAILY_LIMIT || 1500)),
    updatedAt: '',
    updatedBy: 'system',
  };
}

export function invalidateSystemSettingsCache(): void {
  cachedSettings = null;
}

export async function getSystemSettings(): Promise<SystemSettings> {
  const now = Date.now();
  if (cachedSettings && now < cachedSettings.expiresAt) {
    return cachedSettings.data;
  }

  const defaults = getDefaultSystemSettings();
  const db = getAdminDb();
  if (!db) return defaults;

  try {
    const snap = await db.collection('system_settings').doc('global').get();
    if (!snap.exists) {
      cachedSettings = { data: defaults, expiresAt: now + SETTINGS_CACHE_MS };
      return defaults;
    }
    const raw = snap.data() as Omit<Partial<SystemSettings>, 'updatedAt'> & {
      updatedAt?: { toDate?: () => Date } | string;
    };
    const updatedAt =
      typeof raw.updatedAt === 'string'
        ? raw.updatedAt
        : raw.updatedAt?.toDate
          ? raw.updatedAt.toDate().toISOString()
          : '';
    const merged: SystemSettings = {
      demoEnabled: typeof raw.demoEnabled === 'boolean' ? raw.demoEnabled : defaults.demoEnabled,
      askEnabled: typeof raw.askEnabled === 'boolean' ? raw.askEnabled : defaults.askEnabled,
      maintenanceMessage:
        typeof raw.maintenanceMessage === 'string'
          ? raw.maintenanceMessage.slice(0, 240)
          : defaults.maintenanceMessage,
      demoDailyLimit:
        typeof raw.demoDailyLimit === 'number' && raw.demoDailyLimit > 0
          ? Math.floor(raw.demoDailyLimit)
          : defaults.demoDailyLimit,
      askDailyLimit:
        typeof raw.askDailyLimit === 'number' && raw.askDailyLimit > 0
          ? Math.floor(raw.askDailyLimit)
          : defaults.askDailyLimit,
      updatedAt,
      updatedBy: typeof raw.updatedBy === 'string' ? raw.updatedBy : 'system',
    };
    cachedSettings = { data: merged, expiresAt: now + SETTINGS_CACHE_MS };
    return merged;
  } catch {
    return defaults;
  }
}

export async function logAdminAction(params: {
  actorUid: string;
  actorEmail: string;
  action: string;
  target: string;
  details: string;
}): Promise<void> {
  const db = getAdminDb();
  if (!db) return;
  try {
    await db.collection('admin_logs').add({
      actorUid: params.actorUid,
      actorEmail: params.actorEmail,
      action: params.action.slice(0, 80),
      target: params.target.slice(0, 120),
      details: params.details.slice(0, 300),
      createdAt: FieldValue.serverTimestamp(),
    });
  } catch {
    // Non-blocking audit log write
  }
}
