import { describe, expect, it } from 'vitest';
import type { Firestore } from 'firebase-admin/firestore';
import {
  appendPrivacyAuditEvent,
  listPrivacyAuditEvents,
  verifyPrivacyAuditChain,
} from '@/lib/shield/governance/auditChain';
import {
  DEFAULT_PRIVACY_POLICY_VERSION,
  recordConsentDecision,
  ShieldGovernanceError,
} from '@/lib/shield/governance/consentStore';
import {
  createRightsRequest,
  executeErasureRequest,
} from '@/lib/shield/governance/erasureCoordinator';
import {
  computeRule7Deadline,
  createPrivacyIncident,
  getRule7SlaStatus,
  updatePrivacyIncident,
} from '@/lib/shield/governance/incidentWorkflow';
import { runShieldMaintenance, verifyShieldCronSecret } from '@/lib/shield/governance/maintenance';
import { SHIELD_GOVERNANCE_COLLECTIONS } from '@/lib/shield/governance/types';

type DocData = Record<string, unknown>;

function createFakeFirestore() {
  const tables = new Map<string, Map<string, DocData>>();
  const ensureTable = (name: string) => {
    let t = tables.get(name);
    if (!t) {
      t = new Map();
      tables.set(name, t);
    }
    return t;
  };

  const makeSnap = (id: string, data: DocData | undefined) => ({
    id,
    exists: data !== undefined,
    data: () => (data ? structuredClone(data) : undefined),
    get: (field: string) => (data ? data[field] : undefined),
    ref: makeDocRef(id, ''),
  });

  const makeDocRef = (id: string, colName: string) => ({
    id,
    __col: colName,
    get: async () => {
      const data = ensureTable(colName).get(id);
      return {
        ...makeSnap(id, data),
        ref: makeDocRef(id, colName),
      };
    },
    set: async (data: DocData) => {
      ensureTable(colName).set(id, structuredClone(data));
    },
    update: async (patch: DocData) => {
      const cur = ensureTable(colName).get(id) ?? {};
      ensureTable(colName).set(id, { ...cur, ...structuredClone(patch) });
    },
    delete: async () => {
      ensureTable(colName).delete(id);
    },
  });

  const makeQuery = (colName: string, filters: Array<[string, unknown]> = [], max = 500) => ({
    where: (field: string, _op: string, value: unknown) =>
      makeQuery(colName, [...filters, [field, value]], max),
    limit: (n: number) => makeQuery(colName, filters, n),
    startAfter: () => makeQuery(colName, filters, max),
    get: async () => {
      const rows = Array.from(ensureTable(colName).entries())
        .filter(([, data]) => filters.every(([f, v]) => data[f] === v))
        .slice(0, max)
        .map(([id, data]) => ({
          id,
          exists: true,
          data: () => structuredClone(data),
          get: (field: string) => data[field],
          ref: makeDocRef(id, colName),
        }));
      return { empty: rows.length === 0, size: rows.length, docs: rows };
    },
  });

  const db = {
    collection: (name: string) => ({
      doc: (id: string) => makeDocRef(id, name),
      where: (field: string, _op: string, value: unknown) => makeQuery(name, [[field, value]]),
      limit: (n: number) => makeQuery(name, [], n),
    }),
    getAll: async (...refs: Array<ReturnType<typeof makeDocRef>>) =>
      Promise.all(refs.map((r) => r.get())),
    runTransaction: async <T>(fn: (tx: unknown) => Promise<T>): Promise<T> => {
      const tx = {
        get: async (ref: ReturnType<typeof makeDocRef>) => ref.get(),
        set: (ref: ReturnType<typeof makeDocRef>, data: DocData) => {
          ensureTable(ref.__col).set(ref.id, structuredClone(data));
        },
        update: (ref: ReturnType<typeof makeDocRef>, patch: DocData) => {
          const cur = ensureTable(ref.__col).get(ref.id) ?? {};
          ensureTable(ref.__col).set(ref.id, { ...cur, ...structuredClone(patch) });
        },
      };
      return fn(tx);
    },
    batch: () => {
      const ops: Array<() => void> = [];
      return {
        delete: (ref: ReturnType<typeof makeDocRef>) =>
          ops.push(() => ensureTable(ref.__col).delete(ref.id)),
        update: (ref: ReturnType<typeof makeDocRef>, patch: DocData) =>
          ops.push(() => {
            const cur = ensureTable(ref.__col).get(ref.id) ?? {};
            ensureTable(ref.__col).set(ref.id, { ...cur, ...structuredClone(patch) });
          }),
        commit: async () => {
          for (const op of ops) op();
        },
      };
    },
  };

  return { db: db as unknown as Firestore, tables };
}

describe('Shield Wave B — S4 Consent & Purpose Registry', () => {
  it('records transactional grant/withdraw revisions and isolates tenants', async () => {
    const { db, tables } = createFakeFirestore();
    const g1 = await recordConsentDecision(db, {
      workspaceId: 'ws-alpha',
      subjectUid: 'user-1',
      actorUid: 'user-1',
      purposeKey: 'ai_chat_processing',
      noticeVersion: DEFAULT_PRIVACY_POLICY_VERSION,
      granted: true,
      channel: 'web',
    });
    expect(g1.consent.revision).toBe(1);
    expect(g1.consent.granted).toBe(true);
    expect(g1.event.action).toBe('grant');
    // Firestore Admin SDK rejects undefined property values unless explicitly configured
    const storedGrant = tables.get(SHIELD_GOVERNANCE_COLLECTIONS.consents)?.get(g1.consent.id);
    expect(Object.values(storedGrant ?? {}).every((v) => v !== undefined)).toBe(true);
    expect('withdrawnAt' in (storedGrant ?? {})).toBe(false);

    const w1 = await recordConsentDecision(db, {
      workspaceId: 'ws-alpha',
      subjectUid: 'user-1',
      actorUid: 'user-1',
      purposeKey: 'ai_chat_processing',
      noticeVersion: DEFAULT_PRIVACY_POLICY_VERSION,
      granted: false,
      channel: 'web',
    });
    expect(w1.consent.revision).toBe(2);
    expect(w1.consent.granted).toBe(false);
    expect(w1.consent.withdrawnAt).toBeTruthy();

    // Separate tenant gets independent consent record
    const gOther = await recordConsentDecision(db, {
      workspaceId: 'ws-beta',
      subjectUid: 'user-1',
      actorUid: 'user-1',
      purposeKey: 'ai_chat_processing',
      noticeVersion: DEFAULT_PRIVACY_POLICY_VERSION,
      granted: true,
      channel: 'web',
    });
    expect(gOther.consent.revision).toBe(1);
    expect(tables.get(SHIELD_GOVERNANCE_COLLECTIONS.consentEvents)?.size).toBe(3);
  });

  it('rejects unknown purposes and unpublished notice versions', async () => {
    const { db } = createFakeFirestore();
    await expect(
      recordConsentDecision(db, {
        workspaceId: 'personal',
        subjectUid: 'user-1',
        actorUid: 'user-1',
        purposeKey: 'non_existent_purpose',
        noticeVersion: DEFAULT_PRIVACY_POLICY_VERSION,
        granted: true,
        channel: 'web',
      })
    ).rejects.toThrow(ShieldGovernanceError);

    await expect(
      recordConsentDecision(db, {
        workspaceId: 'personal',
        subjectUid: 'user-1',
        actorUid: 'user-1',
        purposeKey: 'ai_chat_processing',
        noticeVersion: 'unpublished-v99',
        granted: true,
        channel: 'web',
      })
    ).rejects.toThrow(ShieldGovernanceError);
  });
});

describe('Shield Wave B — S5 Rights & Erasure Coordinator', () => {
  it('enforces idempotency, deletes scoped records, withdraws consents, and emits honest receipts', async () => {
    const { db, tables } = createFakeFirestore();
    await db.collection('conversations').doc('c1').set({ userId: 'u1', workspaceId: 'ws-a' });
    await db.collection('conversations').doc('c-other').set({ userId: 'u1', workspaceId: 'ws-b' });
    await db
      .collection('conversation_messages')
      .doc('m1')
      .set({ userId: 'u1', workspaceId: 'ws-a' });
    await db.collection('agent_memories').doc('mem1').set({ ownerUid: 'u1', workspaceId: 'ws-a' });
    await db
      .collection('rag_chunks')
      .doc('ch1')
      .set({ userId: 'u1', enterpriseWorkspaceId: 'ws-a' });
    await recordConsentDecision(db, {
      workspaceId: 'ws-a',
      subjectUid: 'u1',
      actorUid: 'u1',
      purposeKey: 'ai_chat_processing',
      noticeVersion: DEFAULT_PRIVACY_POLICY_VERSION,
      granted: true,
      channel: 'web',
    });

    const req1 = await createRightsRequest(db, {
      workspaceId: 'ws-a',
      subjectUid: 'u1',
      type: 'erasure',
      reason: 'User requested workspace erasure.',
      idempotencyKey: 'erase-key-1',
    });
    const reqDup = await createRightsRequest(db, {
      workspaceId: 'ws-a',
      subjectUid: 'u1',
      type: 'erasure',
      reason: 'Duplicate retry.',
      idempotencyKey: 'erase-key-1',
    });
    expect(reqDup.id).toBe(req1.id);

    const executed = await executeErasureRequest(
      db,
      { requestId: req1.id, workspaceId: 'ws-a', actorUid: 'admin-1' },
      { invalidateCaches: async () => 2 }
    );
    expect(executed.status).toBe('completed');
    expect(executed.receipts.find((r) => r.target === 'conversations')?.deletedCount).toBe(1);
    expect(executed.receipts.find((r) => r.target === 'consents')?.deletedCount).toBe(1);
    expect(executed.receipts.find((r) => r.target === 'semantic_cache')?.deletedCount).toBe(2);
    // Other workspace untouched!
    expect(tables.get('conversations')?.has('c-other')).toBe(true);
    expect(tables.get('conversations')?.has('c1')).toBe(false);
  });

  it('respects Rule 8 legal holds and never claims deletion succeeded', async () => {
    const { db, tables } = createFakeFirestore();
    await db.collection('conversations').doc('c1').set({ userId: 'u1', workspaceId: 'ws-hold' });
    const req = await createRightsRequest(db, {
      workspaceId: 'ws-hold',
      subjectUid: 'u1',
      type: 'erasure',
      reason: 'Erase under hold test',
    });
    const held = await executeErasureRequest(db, {
      requestId: req.id,
      workspaceId: 'ws-hold',
      actorUid: 'admin-1',
      legalHold: true,
      legalHoldReason: 'Active security investigation hold.',
    });
    expect(held.status).toBe('partially_completed');
    expect(held.receipts.every((r) => r.outcome === 'legal_hold_exception')).toBe(true);
    expect(tables.get('conversations')?.has('c1')).toBe(true);
  });

  it('blocks cross-workspace erasure execution', async () => {
    const { db } = createFakeFirestore();
    const req = await createRightsRequest(db, {
      workspaceId: 'ws-alpha',
      subjectUid: 'u1',
      type: 'erasure',
      reason: 'Cross-tenant test',
    });
    await expect(
      executeErasureRequest(db, { requestId: req.id, workspaceId: 'ws-beta', actorUid: 'admin-b' })
    ).rejects.toThrow(ShieldGovernanceError);
  });
});

describe('Shield Wave B — S6 Privacy Audit Chain & Rule 7 Incidents', () => {
  it('scrubs PII from audit details and detects chain tampering', async () => {
    const { db } = createFakeFirestore();
    const e1 = await appendPrivacyAuditEvent(db, {
      workspaceId: 'ws-audit',
      actorUid: 'admin-1',
      action: 'consent.grant',
      target: 'ai_chat_processing',
      details: 'Aadhaar 2341 2341 2341 email ops@example.invalid',
    });
    expect(e1.details).not.toContain('2341 2341 2341');
    expect(e1.details).not.toContain('ops@example.invalid');
    expect(e1.details).toContain('[AADHAAR_1]');

    await appendPrivacyAuditEvent(db, {
      workspaceId: 'ws-audit',
      actorUid: 'admin-1',
      action: 'incident.created',
      target: 'inc_1',
      details: 'severity=medium',
    });

    const verified = await listPrivacyAuditEvents(db, 'ws-audit');
    expect(verified.integrity.valid).toBe(true);
    expect(verified.integrity.checked).toBe(2);

    // Tamper first entry
    const tampered = verified.entries.map((entry, idx) =>
      idx === 0 ? { ...entry, action: 'tampered.action' } : entry
    );
    const check = verifyPrivacyAuditChain(tampered);
    expect(check.valid).toBe(false);
    expect(check.brokenAtSeq).toBe(1);
  });

  it('computes exact Rule 7 72-hour deadline, overdue state, and requires draft before approval', async () => {
    const { db } = createFakeFirestore();
    const discovered = '2026-12-28T00:00:00.000Z';
    expect(computeRule7Deadline(discovered)).toBe('2026-12-31T00:00:00.000Z');

    const inc = await createPrivacyIncident(db, {
      workspaceId: 'ws-sec',
      title: 'Tabletop Drill',
      summary: 'Synthetic leak involving PAN ABCDE1234F',
      severity: 'high',
      isDrill: true,
      affectedCategories: ['pan'],
      estimatedSubjects: 0,
      discoveredAt: discovered,
      createdBy: 'admin-1',
    });
    expect(inc.summary).not.toContain('ABCDE1234F');
    expect(inc.summary).toContain('[PAN_1]');
    expect(getRule7SlaStatus(inc, Date.parse('2026-12-31T01:00:00.000Z')).overdue).toBe(true);

    // Cannot approve before generating draft
    await expect(
      updatePrivacyIncident(db, {
        incidentId: inc.id,
        workspaceId: 'ws-sec',
        actorUid: 'admin-1',
        action: 'approve_initial_notice',
      })
    ).rejects.toThrow(ShieldGovernanceError);

    const drafted = await updatePrivacyIncident(db, {
      incidentId: inc.id,
      workspaceId: 'ws-sec',
      actorUid: 'admin-1',
      action: 'draft_initial_notice',
    });
    expect(drafted.initialNoticeDraft?.humanApprovalRequired).toBe(true);
    expect(drafted.initialNoticeDraft?.subject).toContain('SYNTHETIC DRILL');

    const approved = await updatePrivacyIncident(db, {
      incidentId: inc.id,
      workspaceId: 'ws-sec',
      actorUid: 'dpo-1',
      action: 'approve_initial_notice',
    });
    expect(approved.status).toBe('initial_notice_approved');
    expect(approved.dpbiNoticeApprovedBy).toBe('dpo-1');

    const detailDraft = await updatePrivacyIncident(db, {
      incidentId: inc.id,
      workspaceId: 'ws-sec',
      actorUid: 'admin-1',
      action: 'draft_detail_report',
      rootCause: 'Synthetic misconfiguration.',
      remediationPlan: 'Enforced egress gate.',
    });
    expect(detailDraft.detailReportDraft?.stage).toBe('detailed_72h');
    expect(detailDraft.detailReportDraft?.body).toContain('Synthetic misconfiguration.');

    await updatePrivacyIncident(db, {
      incidentId: inc.id,
      workspaceId: 'ws-sec',
      actorUid: 'dpo-1',
      action: 'approve_detail_report',
    });
    await updatePrivacyIncident(db, {
      incidentId: inc.id,
      workspaceId: 'ws-sec',
      actorUid: 'dpo-1',
      action: 'close',
    });
    // Closed incidents are immutable — cannot reopen via draft or update
    await expect(
      updatePrivacyIncident(db, {
        incidentId: inc.id,
        workspaceId: 'ws-sec',
        actorUid: 'admin-1',
        action: 'draft_initial_notice',
      })
    ).rejects.toThrow(ShieldGovernanceError);
  });

  it('verifies >50 sequential audit entries accurately and reports partial slices honestly', async () => {
    const { db } = createFakeFirestore();
    for (let i = 1; i <= 55; i += 1) {
      await appendPrivacyAuditEvent(db, {
        workspaceId: 'ws-many',
        actorUid: 'admin-1',
        action: 'check',
        target: `t_${i}`,
        details: `event=${i}`,
      });
    }
    const full = await listPrivacyAuditEvents(db, 'ws-many', 100);
    expect(full.entries).toHaveLength(55);
    expect(full.integrity.valid).toBe(true);
    expect(full.integrity.checked).toBe(55);
    expect(full.integrity.partial).toBeUndefined();

    const slice = await listPrivacyAuditEvents(db, 'ws-many', 20);
    expect(slice.entries).toHaveLength(20);
    expect(slice.integrity.valid).toBe(true);
    expect(slice.integrity.partial).toBe(true);
    expect(slice.integrity.totalSeq).toBe(55);
  });
});

describe('Shield Automated Maintenance Cron (Rule 8 Retention & Rule 7 SLA)', () => {
  it('fails closed when cron secret is missing, too short, or mismatched', () => {
    expect(verifyShieldCronSecret('abc', '')).toBe('unconfigured');
    expect(verifyShieldCronSecret('short', 'too-short-secret')).toBe('unconfigured');
    const valid = 's'.repeat(32);
    expect(verifyShieldCronSecret('', valid)).toBe('invalid');
    expect(verifyShieldCronSecret('x'.repeat(32), valid)).toBe('invalid');
    expect(verifyShieldCronSecret(valid, valid)).toBe('ok');
  });

  it('runs dry-run safely, deletes only unheld expired records, and flags overdue/due-soon Rule 7 alerts', async () => {
    const { db, tables } = createFakeFirestore();
    const nowMs = Date.parse('2026-12-31T00:00:00.000Z');
    const oldIso = '2026-08-01T00:00:00.000Z';
    const freshIso = '2026-12-20T00:00:00.000Z';

    await db.collection('conversations').doc('old-free').set({
      workspaceId: 'ws-clean',
      updatedAt: oldIso,
    });
    await db.collection('conversations').doc('old-held-doc').set({
      workspaceId: 'ws-clean',
      updatedAt: oldIso,
      legalHold: true,
    });
    await db.collection('conversations').doc('old-held-ws').set({
      workspaceId: 'ws-breach',
      updatedAt: oldIso,
    });
    await db.collection('conversations').doc('fresh').set({
      workspaceId: 'ws-clean',
      updatedAt: freshIso,
    });

    await createPrivacyIncident(db, {
      workspaceId: 'ws-breach',
      title: 'Real Incident Hold Test',
      summary: 'Active incident protecting logs.',
      severity: 'high',
      isDrill: false,
      discoveredAt: '2026-12-27T20:00:00.000Z',
      createdBy: 'admin-1',
    });
    await createPrivacyIncident(db, {
      workspaceId: 'ws-clean',
      title: 'Drill Soon',
      summary: 'Tabletop drill.',
      severity: 'low',
      isDrill: true,
      discoveredAt: '2026-12-28T06:00:00.000Z',
      createdBy: 'admin-1',
    });

    const dry = await runShieldMaintenance(db, {
      dryRun: false,
      autoDeleteEnabled: false,
      nowMs,
    });
    expect(dry.dryRun).toBe(true);
    const convDry = dry.retention.find((r) => r.collection === 'conversations');
    expect(convDry?.expired).toBe(1);
    expect(convDry?.skippedLegalHold).toBe(2);
    expect(convDry?.deleted).toBe(0);
    expect(tables.get('conversations')?.has('old-free')).toBe(true);
    expect(dry.rule7Alerts.overdueCount).toBe(1);
    expect(dry.rule7Alerts.dueSoonCount).toBe(1);

    const live = await runShieldMaintenance(db, {
      dryRun: false,
      autoDeleteEnabled: true,
      nowMs,
    });
    expect(live.dryRun).toBe(false);
    expect(live.retention.find((r) => r.collection === 'conversations')?.deleted).toBe(1);
    expect(tables.get('conversations')?.has('old-free')).toBe(false);
    expect(tables.get('conversations')?.has('old-held-doc')).toBe(true);
    expect(tables.get('conversations')?.has('old-held-ws')).toBe(true);
    expect(tables.get('conversations')?.has('fresh')).toBe(true);

    const audit = await listPrivacyAuditEvents(db, 'global');
    expect(audit.integrity.valid).toBe(true);
    expect(audit.entries.at(-1)?.action).toBe('maintenance.retention_sweep');
  });
});
