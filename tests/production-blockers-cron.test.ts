import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  findDueCronBucketsSince,
  isCronDue,
  isCronDueSince,
  isValidTimeZone,
  validateCronExpression,
} from '@/lib/v51/automations';
import {
  buildDeterministicCronRunId,
  claimCronRun,
  CRON_LEASE_DURATION_MS,
  dispatchSingleCronRun,
  finalizeCronRun,
  scanEnabledSchedulesWithCursor,
  SCHEDULES_COLLECTION,
  type CronScheduleDoc,
} from '@/lib/v51/cronDispatch';
import { WORKFLOW_RUNS_COLLECTION } from '@/lib/v4/workflowStore';
import { clearWorkflowIdempotencyCache, executeWorkflow } from '@/lib/workflows/engine';
import type { WorkflowDefinition } from '@/lib/workflows/types';

const mocks = vi.hoisted(() => ({
  getWorkflowDefById: vi.fn(),
  getWorkspaceForMember: vi.fn(),
}));

vi.mock('@/lib/v4/workflowStore', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/v4/workflowStore')>();
  return {
    ...actual,
    getWorkflowDefById: mocks.getWorkflowDefById,
  };
});

vi.mock('@/lib/workspace/store', () => ({
  getWorkspaceForMember: mocks.getWorkspaceForMember,
}));

import { authorizeScheduleWorkflow } from '@/lib/v51/scheduleDispatch';

interface FakeDocSnapshot {
  id: string;
  exists: boolean;
  data: () => Record<string, unknown> | undefined;
  ref: FakeDocRef;
}

interface FakeDocRef {
  id: string;
  collectionName: string;
  get: () => Promise<FakeDocSnapshot>;
  set: (data: Record<string, unknown>, opts?: { merge?: boolean }) => Promise<void>;
  update: (data: Record<string, unknown>) => Promise<void>;
}

/**
 * Lightweight in-memory Firestore double supporting transactions, `where('==')`,
 * `orderBy(__name__)`, `startAfter`, and `limit` for deterministic cron regression tests.
 */
function createFakeFirestore() {
  const store = new Map<string, Map<string, Record<string, unknown>>>();

  const ensureCol = (name: string) => {
    let col = store.get(name);
    if (!col) {
      col = new Map();
      store.set(name, col);
    }
    return col;
  };

  const makeRef = (collectionName: string, id: string): FakeDocRef => ({
    id,
    collectionName,
    get: async () => {
      const data = ensureCol(collectionName).get(id);
      return {
        id,
        exists: data !== undefined,
        data: () => (data ? structuredClone(data) : undefined),
        ref: makeRef(collectionName, id),
      };
    },
    set: async (data, opts) => {
      const col = ensureCol(collectionName);
      const prev = opts?.merge ? (col.get(id) ?? {}) : {};
      col.set(id, structuredClone({ ...prev, ...data }));
    },
    update: async (data) => {
      const col = ensureCol(collectionName);
      const prev = col.get(id);
      if (!prev) throw new Error(`Missing doc ${collectionName}/${id}`);
      col.set(id, structuredClone({ ...prev, ...data }));
    },
  });

  const makeQuery = (
    collectionName: string,
    filters: Array<{ field: string; value: unknown }> = [],
    cursorId: string | null = null,
    limitCount = Infinity
  ) => ({
    where: (field: string, _op: string, value: unknown) =>
      makeQuery(collectionName, [...filters, { field, value }], cursorId, limitCount),
    orderBy: () => makeQuery(collectionName, filters, cursorId, limitCount),
    startAfter: (idOrDoc: string | FakeDocSnapshot) =>
      makeQuery(
        collectionName,
        filters,
        typeof idOrDoc === 'string' ? idOrDoc : idOrDoc.id,
        limitCount
      ),
    limit: (n: number) => makeQuery(collectionName, filters, cursorId, n),
    get: async () => {
      const col = ensureCol(collectionName);
      let entries = Array.from(col.entries()).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
      for (const f of filters) {
        entries = entries.filter(([, d]) => d[f.field] === f.value);
      }
      if (cursorId !== null) {
        entries = entries.filter(([id]) => id > cursorId);
      }
      const sliced = entries.slice(0, limitCount);
      const docs = sliced.map(([id, d]) => ({
        id,
        exists: true,
        data: () => structuredClone(d),
        ref: makeRef(collectionName, id),
      }));
      return { empty: docs.length === 0, docs };
    },
  });

  const db = {
    collection: (name: string) => ({
      doc: (id: string) => makeRef(name, id),
      ...makeQuery(name),
    }),
    runTransaction: async <T>(
      fn: (tx: {
        get: (ref: FakeDocRef) => Promise<FakeDocSnapshot>;
        set: (ref: FakeDocRef, data: Record<string, unknown>) => void;
        update: (ref: FakeDocRef, data: Record<string, unknown>) => void;
      }) => Promise<T>
    ): Promise<T> => {
      const ops: Array<() => Promise<void>> = [];
      const tx = {
        get: (ref: FakeDocRef) => ref.get(),
        set: (ref: FakeDocRef, data: Record<string, unknown>) => {
          ops.push(() => ref.set(data));
        },
        update: (ref: FakeDocRef, data: Record<string, unknown>) => {
          ops.push(() => ref.update(data));
        },
      };
      const result = await fn(tx);
      for (const op of ops) await op();
      return result;
    },
  };

  return {
    db: db as unknown as FirebaseFirestore.Firestore,
    store,
    docRef: makeRef,
  };
}

const GATED_WORKFLOW: WorkflowDefinition = {
  id: 'wf-gated-sched',
  name: 'Scheduled Gated Workflow',
  description: 'Requires peer admin approval before completion.',
  version: 1,
  nodes: [
    { id: 'n1', type: 'start', position: { x: 0, y: 0 }, data: { label: 'Start' } },
    { id: 'n2', type: 'human_approval', position: { x: 180, y: 0 }, data: { label: 'Approve' } },
    { id: 'n3', type: 'output', position: { x: 360, y: 0 }, data: { label: 'Done' } },
  ],
  edges: [
    { id: 'e1', source: 'n1', target: 'n2' },
    { id: 'e2', source: 'n2', target: 'n3' },
  ],
};

describe('Production Blockers — Cron Evaluation, Durable Dispatch & Workflow Tenant Auth', () => {
  beforeEach(() => {
    mocks.getWorkflowDefById.mockReset();
    mocks.getWorkspaceForMember.mockReset();
    clearWorkflowIdempotencyCache();
  });

  it('validates cron field bounds and IANA time zones strictly', () => {
    expect(validateCronExpression('0 9 * * 1').valid).toBe(true);
    expect(validateCronExpression('*/15 8-18 * * 1-5').valid).toBe(true);
    expect(validateCronExpression('60 9 * * 1').valid).toBe(false);
    expect(validateCronExpression('0 24 * * 1').valid).toBe(false);
    expect(validateCronExpression('0 9 1 13 1').valid).toBe(false);
    expect(validateCronExpression('0 9 ? * 1').valid).toBe(false);

    expect(isValidTimeZone('Asia/Kolkata')).toBe(true);
    expect(isValidTimeZone('UTC')).toBe(true);
    expect(isValidTimeZone('Mars/Olympus')).toBe(false);
  });

  it('evaluates cron expressions in IANA time zones and uses POSIX OR for DOM+DOW', () => {
    // 2027-01-04 is a Monday. 09:00 Asia/Kolkata (UTC+05:30) === 03:30 UTC.
    const mondayIst9am = new Date('2027-01-04T03:30:00.000Z');
    const mondayUtc9am = new Date('2027-01-04T09:00:00.000Z');

    expect(isCronDue('0 9 * * 1', 'Asia/Kolkata', mondayIst9am)).toBe(true);
    expect(isCronDue('0 9 * * 1', 'Asia/Kolkata', mondayUtc9am)).toBe(false);
    expect(isCronDue('0 9 * * 1', 'UTC', mondayUtc9am)).toBe(true);

    // Sunday matches both 0 and 7 (2027-01-03 is Sunday)
    const sundayUtc8am = new Date('2027-01-03T08:00:00.000Z');
    expect(isCronDue('0 8 * * 0', 'UTC', sundayUtc8am)).toBe(true);
    expect(isCronDue('0 8 * * 7', 'UTC', sundayUtc8am)).toBe(true);

    // Standard Vixie/POSIX cron OR when BOTH day-of-month and day-of-week are restricted:
    // "0 9 13 * 5" = 09:00 on the 13th OR on any Friday.
    const fridayJan8 = new Date('2027-01-08T09:00:00.000Z'); // Friday, NOT the 13th
    const wedJan13 = new Date('2027-01-13T09:00:00.000Z'); // Wednesday, IS the 13th
    const thuJan14 = new Date('2027-01-14T09:00:00.000Z'); // Neither
    expect(isCronDue('0 9 13 * 5', 'UTC', fridayJan8)).toBe(true);
    expect(isCronDue('0 9 13 * 5', 'UTC', wedJan13)).toBe(true);
    expect(isCronDue('0 9 13 * 5', 'UTC', thuJan14)).toBe(false);
  });

  it('returns ALL matching occurrences in the lookback window oldest-to-newest', () => {
    const atMinute05 = new Date('2027-01-04T03:05:00.000Z');
    expect(findDueCronBucketsSince('*/2 * * * *', 'UTC', atMinute05, 5)).toEqual([
      '2027-01-04T03:00',
      '2027-01-04T03:02',
      '2027-01-04T03:04',
    ]);

    // Backwards-compatible helper still returns the latest match
    const threeMinutesLate = new Date('2027-01-04T03:33:00.000Z');
    expect(isCronDueSince('0 9 * * 1', 'Asia/Kolkata', threeMinutesLate, 5)).toEqual({
      due: true,
      matchedBucket: '2027-01-04T03:30',
    });

    const tenMinutesLate = new Date('2027-01-04T03:40:00.000Z');
    expect(isCronDueSince('0 9 * * 1', 'Asia/Kolkata', tenMinutesLate, 5)).toEqual({
      due: false,
      matchedBucket: null,
    });
  });

  it('recovers interrupted runs via expiring fenced leases (after claim & after execution before save)', async () => {
    const { db, store, docRef } = createFakeFirestore();
    const simpleWf = {
      id: 'wf-simple-recover',
      name: 'Simple Recover WF',
      description: '',
      version: 1,
      workspaceId: 'ws-a',
      ownerUid: 'u1',
      nodes: [
        { id: 'n1', type: 'start', position: { x: 0, y: 0 }, data: { label: 'Start' } },
        { id: 'n2', type: 'output', position: { x: 180, y: 0 }, data: { label: 'Done' } },
      ],
      edges: [{ id: 'e1', source: 'n1', target: 'n2' }],
    };
    const schedule: CronScheduleDoc = {
      id: 'sched-recover',
      name: 'Hourly Sync',
      cron: '0 * * * *',
      timezone: 'UTC',
      workflowId: simpleWf.id,
      ownerUid: 'u1',
      workspaceId: 'ws-a',
      enabled: true,
      maxRetries: 2,
    };
    const scheduleRef = docRef(SCHEDULES_COLLECTION, 'sched-recover');
    await scheduleRef.set(schedule as unknown as Record<string, unknown>);
    mocks.getWorkspaceForMember.mockResolvedValue({ role: 'editor' });
    mocks.getWorkflowDefById.mockResolvedValue(simpleWf);

    const bucket = '2027-01-04T01:00'; // far outside a 5-min lookback window
    const runId = buildDeterministicCronRunId('sched-recover', bucket);
    const t0 = Date.parse('2027-01-04T01:00:05.000Z');

    // Scenario A: Worker 1 claims the run and crashes before executing.
    const claim1 = await claimCronRun({
      db,
      runId,
      scheduleId: 'sched-recover',
      schedule,
      matchedBucket: bucket,
      nowMs: t0,
    });
    expect(claim1.claimed).toBe(true);
    expect(claim1.attempt).toBe(1);

    // While Worker 1's lease is active, Worker 2 cannot steal it.
    const blocked = await claimCronRun({
      db,
      runId,
      scheduleId: 'sched-recover',
      schedule,
      matchedBucket: bucket,
      nowMs: t0 + 10_000,
    });
    expect(blocked.claimed).toBe(false);
    expect(blocked.reason).toBe('lease_active');

    // After lease expires (3 hours later, well outside lookback), Worker 2 reclaims & completes.
    const tExpired = t0 + CRON_LEASE_DURATION_MS + 1_000;
    const recovered = await dispatchSingleCronRun({
      db,
      scheduleRef: scheduleRef as unknown as FirebaseFirestore.DocumentReference,
      scheduleId: 'sched-recover',
      schedule,
      matchedBucket: bucket,
      nowMs: tExpired,
    });
    expect(recovered.outcome).toBe('triggered');
    expect(recovered.status).toBe('completed');
    expect(recovered.runId).toBe(runId);

    // Stale Worker 1 trying to finalize with old leaseToken MUST be rejected.
    const staleWrite = await finalizeCronRun({
      db,
      runId,
      claim: claim1,
      status: 'failed',
      cronRecoverable: false,
      checkpointPatch: { failureReason: 'stale_worker' },
      nowMs: tExpired + 1_000,
    });
    expect(staleWrite).toBe(false);
    expect(store.get(WORKFLOW_RUNS_COLLECTION)?.get(runId)?.status).toBe('completed');
    expect(store.get(WORKFLOW_RUNS_COLLECTION)?.get(runId)?.cronRecoverable).toBe(false);

    // Scenario B: Worker executes executeWorkflow successfully, then crashes BEFORE saving Firestore.
    const bucketB = '2027-01-04T02:00';
    const runIdB = buildDeterministicCronRunId('sched-recover', bucketB);
    const claimB = await claimCronRun({
      db,
      runId: runIdB,
      scheduleId: 'sched-recover',
      schedule,
      matchedBucket: bucketB,
      nowMs: t0,
    });
    expect(claimB.claimed).toBe(true);
    // Simulate executeWorkflow already ran and stored its idempotency receipt before crash.
    const preExec = await executeWorkflow({
      workflow: {
        id: 'wf-exec-before-crash',
        name: 'Pre-exec WF',
        description: '',
        version: 1,
        nodes: [
          { id: 'n1', type: 'start', position: { x: 0, y: 0 }, data: { label: 'Start' } },
          { id: 'n2', type: 'output', position: { x: 180, y: 0 }, data: { label: 'Done' } },
        ],
        edges: [{ id: 'e1', source: 'n1', target: 'n2' }],
      },
      inputText: `Scheduled execution for "${schedule.name}" (${bucketB})`,
      workspaceId: 'ws-a',
      userId: 'u1',
      dryRunNoLlm: true,
      preferredRunId: runIdB,
      idempotencyKey: runIdB,
      requestId: runIdB,
    });
    expect(preExec.status).toBe('completed');
    expect(preExec.runId).toBe(runIdB);

    mocks.getWorkflowDefById.mockResolvedValue({
      id: 'wf-exec-before-crash',
      name: 'Pre-exec WF',
      description: '',
      version: 1,
      workspaceId: 'ws-a',
      ownerUid: 'u1',
      nodes: [
        { id: 'n1', type: 'start', position: { x: 0, y: 0 }, data: { label: 'Start' } },
        { id: 'n2', type: 'output', position: { x: 180, y: 0 }, data: { label: 'Done' } },
      ],
      edges: [{ id: 'e1', source: 'n1', target: 'n2' }],
    });

    // Retry tick recovers the expired run using the same idempotencyKey and persists completed status.
    const recoveredB = await dispatchSingleCronRun({
      db,
      scheduleRef: scheduleRef as unknown as FirebaseFirestore.DocumentReference,
      scheduleId: 'sched-recover',
      schedule: { ...schedule, workflowId: 'wf-exec-before-crash' },
      matchedBucket: bucketB,
      nowMs: tExpired,
    });
    expect(recoveredB.outcome).toBe('triggered');
    expect(recoveredB.status).toBe('completed');
    expect(store.get(WORKFLOW_RUNS_COLLECTION)?.get(runIdB)?.status).toBe('completed');
    expect(store.get(WORKFLOW_RUNS_COLLECTION)?.get(runIdB)?.cronRecoverable).toBe(false);
  });

  it('transitions exhausted expired-lease running records to terminal failed instead of stranding', async () => {
    const { db, store } = createFakeFirestore();
    const schedule: CronScheduleDoc = {
      id: 'sched-exhaust',
      name: 'One-shot',
      cron: '0 * * * *',
      timezone: 'UTC',
      workflowId: 'tpl-technical-seo-audit',
      ownerUid: 'u1',
      enabled: true,
      maxRetries: 0, // maxAttempts = 1
    };
    const runId = buildDeterministicCronRunId('sched-exhaust', '2027-01-04T03:00');
    const t0 = Date.parse('2027-01-04T03:00:00.000Z');
    const claim = await claimCronRun({
      db,
      runId,
      scheduleId: 'sched-exhaust',
      schedule,
      matchedBucket: '2027-01-04T03:00',
      nowMs: t0,
    });
    expect(claim.claimed).toBe(true);

    const retry = await claimCronRun({
      db,
      runId,
      scheduleId: 'sched-exhaust',
      schedule,
      matchedBucket: '2027-01-04T03:00',
      nowMs: t0 + CRON_LEASE_DURATION_MS + 1_000,
    });
    expect(retry.claimed).toBe(false);
    expect(retry.reason).toBe('exhausted');
    const doc = store.get(WORKFLOW_RUNS_COLLECTION)?.get(runId);
    expect(doc?.status).toBe('failed');
    expect(doc?.cronRecoverable).toBe(false);
  });

  it('shares a valid UUID run ID between scheduled run record, engine checkpoint, and approval resume', async () => {
    const { db, store, docRef } = createFakeFirestore();
    const schedule: CronScheduleDoc = {
      id: 'sched-gated',
      name: 'Gated Nightly',
      cron: '0 2 * * *',
      timezone: 'UTC',
      workflowId: GATED_WORKFLOW.id,
      ownerUid: 'editor-1',
      workspaceId: 'ws-a',
      enabled: true,
      maxRetries: 1,
    };
    const scheduleRef = docRef(SCHEDULES_COLLECTION, 'sched-gated');
    await scheduleRef.set(schedule as unknown as Record<string, unknown>);
    mocks.getWorkspaceForMember.mockResolvedValue({ role: 'editor' });
    mocks.getWorkflowDefById.mockResolvedValue({
      ...GATED_WORKFLOW,
      workspaceId: 'ws-a',
      ownerUid: 'editor-1',
    });

    const dispatched = await dispatchSingleCronRun({
      db,
      scheduleRef: scheduleRef as unknown as FirebaseFirestore.DocumentReference,
      scheduleId: 'sched-gated',
      schedule,
      matchedBucket: '2027-01-04T02:00',
      nowMs: Date.parse('2027-01-04T02:00:00.000Z'),
    });

    expect(dispatched.outcome).toBe('triggered');
    expect(dispatched.status).toBe('awaiting_approval');
    expect(dispatched.runId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-a[0-9a-f]{3}-[0-9a-f]{12}$/
    );

    const saved = store.get(WORKFLOW_RUNS_COLLECTION)?.get(dispatched.runId) as {
      status: string;
      checkpointState: { engineRunId: string; checkpointNodeId: string };
    };
    expect(saved.status).toBe('awaiting_approval');
    expect(saved.checkpointState.engineRunId).toBe(dispatched.runId);
    expect(saved.checkpointState.checkpointNodeId).toBe('n2');

    // Peer admin approves using the persisted shared runId + checkpointNodeId -> completes!
    const resumed = await executeWorkflow({
      workflow: GATED_WORKFLOW,
      inputText: '',
      workspaceId: 'ws-a',
      userId: 'admin-2',
      resumeRunId: saved.checkpointState.engineRunId,
      expectedCheckpointNodeId: saved.checkpointState.checkpointNodeId,
      approvalDecision: 'approved',
      dryRunNoLlm: true,
      requestId: 'req-approve-sched',
    });
    expect(resumed.status).toBe('completed');
    expect(resumed.runId).toBe(dispatched.runId);
  });

  it('rotates cursor across more than 1,000 enabled schedules with zero starvation', async () => {
    const { db, docRef } = createFakeFirestore();
    for (let i = 1; i <= 1_200; i += 1) {
      const id = `sched_${String(i).padStart(4, '0')}`;
      await docRef(SCHEDULES_COLLECTION, id).set({ id, enabled: true });
    }

    const tick1 = await scanEnabledSchedulesWithCursor({
      db,
      pageSize: 50,
      maxPages: 20,
      nowMs: 1_000,
    });
    expect(tick1.docs).toHaveLength(1_000);
    expect(tick1.docs[0].id).toBe('sched_0001');
    expect(tick1.docs[999].id).toBe('sched_1000');
    expect(tick1.nextCursor).toBe('sched_1000');

    const tick2 = await scanEnabledSchedulesWithCursor({
      db,
      pageSize: 50,
      maxPages: 20,
      nowMs: 2_000,
    });
    expect(tick2.docs).toHaveLength(200);
    expect(tick2.docs[0].id).toBe('sched_1001');
    expect(tick2.docs[199].id).toBe('sched_1200');
    expect(tick2.nextCursor).toBeNull();

    // Tick 3 starts cleanly at the beginning again
    const tick3 = await scanEnabledSchedulesWithCursor({
      db,
      pageSize: 50,
      maxPages: 20,
      nowMs: 3_000,
    });
    expect(tick3.docs[0].id).toBe('sched_0001');
  });

  it('blocks deleted workflows, cross-workspace IDs, and revoked access in authorizeScheduleWorkflow', async () => {
    mocks.getWorkspaceForMember.mockResolvedValue({ role: 'editor' });
    mocks.getWorkflowDefById.mockResolvedValue(null);
    const deletedRes = await authorizeScheduleWorkflow({
      workflowId: 'wf-deleted',
      workspaceId: 'ws-a',
      actorUid: 'u1',
    });
    expect(deletedRes.ok).toBe(false);
    if (!deletedRes.ok) {
      expect(deletedRes.status).toBe(404);
      expect(deletedRes.reason).toBe('workflow_not_found');
    }

    mocks.getWorkspaceForMember.mockResolvedValue({ role: 'editor' });
    mocks.getWorkflowDefById.mockResolvedValue({
      id: 'wf-b',
      name: 'Tenant B Workflow',
      version: 1,
      workspaceId: 'ws-b',
      ownerUid: 'u2',
      nodes: [],
      edges: [],
    });
    const crossRes = await authorizeScheduleWorkflow({
      workflowId: 'wf-b',
      workspaceId: 'ws-a',
      actorUid: 'u1',
    });
    expect(crossRes.ok).toBe(false);
    if (!crossRes.ok) {
      expect(crossRes.status).toBe(404);
      expect(crossRes.reason).toBe('tenant_mismatch');
    }

    mocks.getWorkspaceForMember.mockResolvedValue({ role: 'viewer' });
    const revokedRes = await authorizeScheduleWorkflow({
      workflowId: 'tpl-technical-seo-audit',
      workspaceId: 'ws-a',
      actorUid: 'u1',
    });
    expect(revokedRes.ok).toBe(false);
    if (!revokedRes.ok) {
      expect(revokedRes.status).toBe(403);
      expect(revokedRes.reason).toBe('access_revoked');
    }

    mocks.getWorkspaceForMember.mockResolvedValue({ role: 'owner' });
    mocks.getWorkflowDefById.mockResolvedValue({
      id: 'wf-personal',
      name: 'Personal WF',
      version: 1,
      workspaceId: null,
      ownerUid: 'u1',
      nodes: [],
      edges: [],
    });
    const personalInWs = await authorizeScheduleWorkflow({
      workflowId: 'wf-personal',
      workspaceId: 'ws-a',
      actorUid: 'u1',
    });
    expect(personalInWs.ok).toBe(false);
    if (!personalInWs.ok) {
      expect(personalInWs.reason).toBe('tenant_mismatch');
    }
  });

  it('verifies durable cron route wiring and RAG Sandbox hardening invariants', () => {
    const cronSrc = fs.readFileSync(
      path.join(process.cwd(), 'src/app/api/automations/cron/route.ts'),
      'utf8'
    );
    expect(cronSrc).toContain('cronRecoverable');
    expect(cronSrc).toContain('scanEnabledSchedulesWithCursor');
    expect(cronSrc).toContain('findDueCronBucketsSince');
    expect(cronSrc).toContain('dispatchSingleCronRun');

    const ragSrc = fs.readFileSync(
      path.join(process.cwd(), 'src/components/features/tools/RagSandboxView.tsx'),
      'utf8'
    );
    expect(ragSrc).not.toContain("verification.status === 'warning'");
    expect(ragSrc).toContain("verification.status !== 'verified'");
    expect(ragSrc).toContain('expectedTerms: []');
  });
});
