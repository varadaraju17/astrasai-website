import { FieldValue } from 'firebase-admin/firestore';
import * as Sentry from '@sentry/nextjs';
import { z } from 'zod';
import type { AgentSkillId, EnterpriseFeatureFlagId, SystemSettings } from '@/types';
import { getAdminDb } from '@/lib/firebase/admin';

const enabledSkillsPatchSchema = z
  .object({
    chat: z.boolean().optional(),
    fetch_url: z.boolean().optional(),
    website_builder: z.boolean().optional(),
    seo_snapshot: z.boolean().optional(),
    invoice_auditor: z.boolean().optional(),
    doc_studio: z.boolean().optional(),
    brand_snapshot: z.boolean().optional(),
    claim_evidence: z.boolean().optional(),
    voice_studio: z.boolean().optional(),
    rag_sandbox: z.boolean().optional(),
  })
  .strict();

const featureFlagsPatchSchema = z
  .object({
    workspace_os: z.boolean().optional(),
    playground: z.boolean().optional(),
    agent_studio: z.boolean().optional(),
    workflow_studio: z.boolean().optional(),
    mcp_hub: z.boolean().optional(),
    eval_studio: z.boolean().optional(),
    model_lab: z.boolean().optional(),
    security_lab: z.boolean().optional(),
    observability: z.boolean().optional(),
    dark_mode: z.boolean().optional(),
  })
  .strict();

export const DEFAULT_ENABLED_SKILLS: Record<AgentSkillId, boolean> = {
  chat: true,
  fetch_url: true,
  website_builder: true,
  // New skills default OFF — ship safely dark and enable per-skill in /admin
  seo_snapshot: false,
  invoice_auditor: false,
  doc_studio: false,
  brand_snapshot: false,
  claim_evidence: false,
  voice_studio: false,
  rag_sandbox: false,
};

// All incomplete / experimental enterprise modules ship dark by default.
export const DEFAULT_FEATURE_FLAGS: Record<EnterpriseFeatureFlagId, boolean> = {
  workspace_os: false,
  playground: false,
  agent_studio: false,
  workflow_studio: false,
  mcp_hub: false,
  eval_studio: false,
  model_lab: false,
  security_lab: false,
  observability: false,
  dark_mode: false,
};

export const settingsPatchSchema = z.object({
  demoEnabled: z.boolean().optional(),
  askEnabled: z.boolean().optional(),
  agentEnabled: z.boolean().optional(),
  enabledSkills: enabledSkillsPatchSchema.optional(),
  featureFlags: featureFlagsPatchSchema.optional(),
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
    agentEnabled: true,
    enabledSkills: { ...DEFAULT_ENABLED_SKILLS },
    featureFlags: { ...DEFAULT_FEATURE_FLAGS },
    maintenanceMessage: '',
    demoDailyLimit: configuredCap(process.env.DEMO_GLOBAL_DAILY_LIMIT, 200, 100_000),
    askDailyLimit: configuredCap(process.env.ASK_GLOBAL_DAILY_LIMIT, 1500, 500_000),
    updatedAt: '',
    updatedBy: 'system',
  };
}

export function isSkillEnabled(settings: SystemSettings, skillId: AgentSkillId): boolean {
  if (settings.agentEnabled === false) return false;
  const overrides = settings.enabledSkills || {};
  if (typeof overrides[skillId] === 'boolean') return overrides[skillId];
  return DEFAULT_ENABLED_SKILLS[skillId];
}

export function isFeatureEnabled(
  settings: SystemSettings,
  flagId: EnterpriseFeatureFlagId
): boolean {
  const overrides = settings.featureFlags || {};
  if (typeof overrides[flagId] === 'boolean') return overrides[flagId];
  return DEFAULT_FEATURE_FLAGS[flagId];
}

const SETTINGS_CACHE_TTL_MS = 5_000;
let settingsCache: { value: SystemSettings; expiresAt: number } | null = null;

export function resetSystemSettingsCache(): void {
  settingsCache = null;
}

export async function getSystemSettings(): Promise<SystemSettings> {
  if (process.env.NODE_ENV !== 'test' && settingsCache && Date.now() < settingsCache.expiresAt) {
    return settingsCache.value;
  }
  try {
    const db = getAdminDb();
    if (!db) throw new SystemSettingsUnavailable();
    const snap = await db.collection('system_settings').doc('global').get();
    const defaults = getDefaultSystemSettings();
    const resolved: SystemSettings = !snap.exists
      ? defaults
      : (() => {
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
            enabledSkills: {
              ...DEFAULT_ENABLED_SKILLS,
              ...(validated.enabledSkills || {}),
            },
            featureFlags: {
              ...DEFAULT_FEATURE_FLAGS,
              ...(validated.featureFlags || {}),
            },
            updatedAt,
            updatedBy: typeof raw.updatedBy === 'string' ? raw.updatedBy : 'system',
          };
        })();
    if (process.env.NODE_ENV !== 'test') {
      settingsCache = { value: resolved, expiresAt: Date.now() + SETTINGS_CACHE_TTL_MS };
    }
    return resolved;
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
