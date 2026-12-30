import crypto from 'node:crypto';
import type { Firestore, QueryDocumentSnapshot } from 'firebase-admin/firestore';
import { appendPrivacyAuditEvent } from './auditChain';
import { DEFAULT_PRIVACY_PURPOSES } from './consentStore';
import { getRule7SlaStatus } from './incidentWorkflow';
import { SHIELD_GOVERNANCE_COLLECTIONS, type PrivacyIncidentRecord } from './types';

export const MIN_CRON_SECRET_LENGTH = 24;
export const RULE7_DUE_SOON_HOURS = 12;

export interface RetentionTargetSummary {
  purposeKey: string;
  collection: string;
  retentionDays: number;
  scanned: number;
  expired: number;
  deleted: number;
  skippedLegalHold: number;
}

export interface Rule7AlertItem {
  id: string;
  workspaceId: string;
  severity: string;
  status: string;
  isDrill: boolean;
  remainingHours: number;
  overdue: boolean;
  dueSoon: boolean;
}

export interface ShieldMaintenanceReport {
  ranAt: string;
  dryRun: boolean;
  autoDeleteEnabled: boolean;
  retention: RetentionTargetSummary[];
  rule7Alerts: {
    activeCount: number;
    overdueCount: number;
    dueSoonCount: number;
    items: Rule7AlertItem[];
  };
}

/**
 * Timing-safe verification of the cron bearer/header secret.
 * Fails closed when the configured secret is missing or shorter than 24 characters.
 */
export function verifyShieldCronSecret(
  provided: string | null | undefined,
  configured: string | null | undefined
): 'ok' | 'unconfigured' | 'invalid' {
  const expected = (configured ?? '').trim();
  if (expected.length < MIN_CRON_SECRET_LENGTH) {
    return 'unconfigured';
  }
  const actual = (provided ?? '').trim();
  if (!actual) return 'invalid';

  const expectedDigest = crypto.createHash('sha256').update(expected, 'utf8').digest();
  const actualDigest = crypto.createHash('sha256').update(actual, 'utf8').digest();
  return crypto.timingSafeEqual(expectedDigest, actualDigest) ? 'ok' : 'invalid';
}

function parseTimestampMs(raw: unknown): number | null {
  if (typeof raw === 'string') {
    const ms = Date.parse(raw);
    return Number.isFinite(ms) ? ms : null;
  }
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return raw;
  }
  if (raw && typeof raw === 'object' && 'toMillis' in raw && typeof raw.toMillis === 'function') {
    const ms = (raw as { toMillis: () => number }).toMillis();
    return Number.isFinite(ms) ? ms : null;
  }
  return null;
}

const RETENTION_COLLECTIONS: ReadonlyArray<{
  purposeKey: string;
  collection: string;
  workspaceField: string;
  timestampField: string;
}> = [
  {
    purposeKey: 'ai_chat_processing',
    collection: 'conversations',
    workspaceField: 'workspaceId',
    timestampField: 'updatedAt',
  },
  {
    purposeKey: 'persistent_agent_memory',
    collection: 'agent_memories',
    workspaceField: 'workspaceId',
    timestampField: 'updatedAt',
  },
  {
    purposeKey: 'knowledge_rag_indexing',
    collection: 'rag_chunks',
    workspaceField: 'enterpriseWorkspaceId',
    timestampField: 'createdAt',
  },
];

/**
 * Runs DPDP Rule 8 retention/expiry sweep (dry-run by default) and Rule 7 72-hour SLA check.
 * - Never deletes records protected by `legalHold: true` or belonging to a workspace with an
 *   active non-drill incident.
 * - Emits counts/status metadata only — zero raw PII or document bodies.
 * - Never auto-sends external DPBI or customer notices.
 */
export async function runShieldMaintenance(
  db: Firestore,
  options: {
    dryRun?: boolean;
    autoDeleteEnabled?: boolean;
    nowMs?: number;
    limitPerCollection?: number;
  } = {}
): Promise<ShieldMaintenanceReport> {
  const nowMs = options.nowMs ?? Date.now();
  const autoDeleteEnabled = Boolean(options.autoDeleteEnabled);
  const dryRun = options.dryRun !== false || !autoDeleteEnabled;
  const limitPerCollection = Math.min(Math.max(options.limitPerCollection ?? 100, 1), 250);

  // 1. Inspect active incidents first for Rule 7 SLA alerts & legal-hold workspace set
  const incSnap = await db.collection(SHIELD_GOVERNANCE_COLLECTIONS.incidents).limit(100).get();
  const heldWorkspaces = new Set<string>();
  const alertItems: Rule7AlertItem[] = [];

  for (const doc of incSnap.docs) {
    const inc = { id: doc.id, ...(doc.data() as Omit<PrivacyIncidentRecord, 'id'>) };
    const sla = getRule7SlaStatus(inc, nowMs);
    if (!sla.resolved) {
      if (!inc.isDrill) heldWorkspaces.add(inc.workspaceId);
      const dueSoon = !sla.overdue && sla.remainingHours <= RULE7_DUE_SOON_HOURS;
      alertItems.push({
        id: inc.id,
        workspaceId: inc.workspaceId,
        severity: inc.severity,
        status: inc.status,
        isDrill: inc.isDrill,
        remainingHours: sla.remainingHours,
        overdue: sla.overdue,
        dueSoon,
      });
    }
  }

  // Sort most urgent first (overdue / lowest remainingHours)
  alertItems.sort((a, b) => a.remainingHours - b.remainingHours);

  // 2. Resolve retention windows from default + any active custom purpose docs
  const retentionByPurpose = new Map<string, number>();
  for (const p of DEFAULT_PRIVACY_PURPOSES) {
    retentionByPurpose.set(p.key, p.retentionDays);
  }
  const purposeSnap = await db
    .collection(SHIELD_GOVERNANCE_COLLECTIONS.purposes)
    .where('active', '==', true)
    .limit(50)
    .get();
  for (const doc of purposeSnap.docs) {
    const key = doc.get('key');
    const days = doc.get('retentionDays');
    const ws = doc.get('workspaceId');
    if (
      ws === 'global' &&
      typeof key === 'string' &&
      typeof days === 'number' &&
      Number.isFinite(days) &&
      days >= 1
    ) {
      retentionByPurpose.set(key, days);
    }
  }

  // 3. Bounded Rule 8 retention sweep
  const retention: RetentionTargetSummary[] = [];
  for (const target of RETENTION_COLLECTIONS) {
    const retentionDays = retentionByPurpose.get(target.purposeKey) ?? 90;
    const cutoffMs = nowMs - retentionDays * 86_400_000;
    const page = await db.collection(target.collection).limit(limitPerCollection).get();

    const toDelete: QueryDocumentSnapshot[] = [];
    let expired = 0;
    let skippedLegalHold = 0;

    for (const doc of page.docs) {
      const tsMs =
        parseTimestampMs(doc.get(target.timestampField)) ?? parseTimestampMs(doc.get('createdAt'));
      if (tsMs === null || tsMs > cutoffMs) continue;

      const wsId = doc.get(target.workspaceField);
      const isHeld =
        doc.get('legalHold') === true || (typeof wsId === 'string' && heldWorkspaces.has(wsId));

      if (isHeld) {
        skippedLegalHold += 1;
        continue;
      }

      expired += 1;
      toDelete.push(doc);
    }

    let deleted = 0;
    if (!dryRun && toDelete.length > 0) {
      const batch = db.batch();
      for (const doc of toDelete) {
        batch.delete(doc.ref);
        deleted += 1;
      }
      await batch.commit();
    }

    retention.push({
      purposeKey: target.purposeKey,
      collection: target.collection,
      retentionDays,
      scanned: page.docs.length,
      expired,
      deleted,
      skippedLegalHold,
    });
  }

  const totalDeleted = retention.reduce((sum, r) => sum + r.deleted, 0);
  const totalExpired = retention.reduce((sum, r) => sum + r.expired, 0);
  const overdueCount = alertItems.filter((a) => a.overdue).length;
  const dueSoonCount = alertItems.filter((a) => a.dueSoon).length;

  if (!dryRun && totalDeleted > 0) {
    await appendPrivacyAuditEvent(db, {
      workspaceId: 'global',
      actorUid: 'system:shield-cron',
      action: 'maintenance.retention_sweep',
      target: 'rule8_retention',
      details: `expired=${totalExpired} deleted=${totalDeleted} overdueRule7=${overdueCount}`,
    });
  }

  return {
    ranAt: new Date(nowMs).toISOString(),
    dryRun,
    autoDeleteEnabled,
    retention,
    rule7Alerts: {
      activeCount: alertItems.length,
      overdueCount,
      dueSoonCount,
      items: alertItems,
    },
  };
}
