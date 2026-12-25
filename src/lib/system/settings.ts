import { FieldValue } from 'firebase-admin/firestore';
import * as Sentry from '@sentry/nextjs';
import { z } from 'zod';
import type { SystemSettings } from '@/types';
import { getAdminDb } from '@/lib/firebase/admin';

export const settingsPatchSchema = z.object({
  demoEnabled: z.boolean().optional(),
  askEnabled: z.boolean().optional(),
  maintenanceMessage: z.string().trim().max(240).optional(),
  demoDailyLimit: z.number().int().min(1).max(100_000).optional(),
  askDailyLimit: z.number().int().min(1).max(500_000).optional(),
});

export class SystemSettingsUnavailable extends Error {}

function configuredCap(value: string | undefined, fallback: number, max: number): number {
  if (!value?.trim()) return fallback;
  const limit = Number(value);
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > max) {
    throw new SystemSettingsUnavailable();
  }
  return limit;
}

export function getDefaultSystemSettings(): SystemSettings {
  return {
    demoEnabled: true,
    askEnabled: true,
    maintenanceMessage: '',
    demoDailyLimit: configuredCap(process.env.DEMO_GLOBAL_DAILY_LIMIT, 200, 100_000),
    askDailyLimit: configuredCap(process.env.ASK_GLOBAL_DAILY_LIMIT, 1500, 500_000),
    updatedAt: '',
    updatedBy: 'system',
  };
}

export async function getSystemSettings(): Promise<SystemSettings> {
  try {
    const db = getAdminDb();
    if (!db) throw new SystemSettingsUnavailable();
    const snap = await db.collection('system_settings').doc('global').get();
    const defaults = getDefaultSystemSettings();
    if (!snap.exists) return defaults;
    const raw = snap.data() as Omit<Partial<SystemSettings>, 'updatedAt'> & {
      updatedAt?: { toDate?: () => Date } | string;
    };
    const validated = settingsPatchSchema.parse(raw);
    const updatedAt =
      typeof raw.updatedAt === 'string'
        ? raw.updatedAt
        : raw.updatedAt?.toDate
          ? raw.updatedAt.toDate().toISOString()
          : '';
    return {
      ...defaults,
      ...validated,
      updatedAt,
      updatedBy: typeof raw.updatedBy === 'string' ? raw.updatedBy : 'system',
    };
  } catch {
    throw new SystemSettingsUnavailable();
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
    Sentry.captureMessage('Could not persist admin audit event.', 'warning');
  }
}
