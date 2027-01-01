import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST as approvePost } from '@/app/api/approvals/[runId]/decision/route';
import { parseLookbackMinutes } from '@/app/api/automations/cron/route';
import { POST as startRunPost } from '@/app/api/workflows/runs/route';
import { requireActiveUser } from '@/lib/auth/authorize';
import { getAdminDb, isFirebaseAdminConfigured } from '@/lib/firebase/admin';
import { checkRateLimit } from '@/lib/security/rateLimit';
import {
  buildDeterministicCronRunId,
  dispatchSingleCronRun,
  scanEnabledSchedulesWithCursor,
  type CronScheduleDoc,
} from '@/lib/v51/cronDispatch';
import { findDueCronBucketsSince, isCronDue, scheduleRuleSchema } from '@/lib/v51/automations';
import {
  createWorkflowRun,
  finalizeWorkflowRunRecord,
  getWorkflowDefById,
  getWorkflowRunById,
} from '@/lib/v4/workflowStore';
import { executeWorkflow } from '@/lib/workflows/engine';
import type { WorkflowDefinition } from '@/lib/workflows/types';
import { appendWorkspaceAuditLog } from '@/lib/workspace/auditLog';
import { getWorkspaceForMember } from '@/lib/workspace/store';

vi.mock('@/lib/auth/authorize', () => ({ requireActiveUser: vi.fn() }));
vi.mock('@/lib/security/rateLimit', () => ({ checkRateLimit: vi.fn() }));
vi.mock('@/lib/firebase/admin', () => ({
  getAdminDb: vi.fn(),
  isFirebaseAdminConfigured: vi.fn(),
}));
vi.mock('@/lib/system/settings', () => ({
  getSystemSettings: vi.fn().mockResolvedValue({}),
  isFeatureEnabled: vi.fn().mockReturnValue(true),
}));
vi.mock('@/lib/workspace/store', () => ({ getWorkspaceForMember: vi.fn() }));
vi.mock('@/lib/workspace/auditLog', () => ({ appendWorkspaceAuditLog: vi.fn() }));
vi.mock('@/lib/workflows/engine', () => ({ executeWorkflow: vi.fn() }));
vi.mock('@/lib/v4/workflowStore', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/v4/workflowStore')>();
  return {
    ...actual,
    createWorkflowRun: vi.fn(),
    finalizeWorkflowRunRecord: vi.fn(),
    getWorkflowDefById: vi.fn(),
    getWorkflowRunById: vi.fn(),
  };
});

const TWO_NODE_WF: WorkflowDefinition = {
  id: 'wf-two-node',
  name: 'Two Node Test',
  description: '',
  version: 1,
  nodes: [
    { id: 'n1', type: 'start', position: { x: 0, y: 0 }, data: { label: 'Start' } },
    { id: 'n2', type: 'output', position: { x: 200, y: 0 }, data: { label: 'Done' } },
  ],
  edges: [{ id: 'e1', source: 'n1', target: 'n2' }],
};

function jsonPost(url: string, body: unknown) {
  return new Request(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', origin: 'https://astrasai.in' },
    body: JSON.stringify(body),
  });
}

describe('Phase 1 Release Blockers (A–D)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(requireActiveUser).mockResolvedValue({
      user: { uid: 'u-admin', email: 'a@example.com', role: 'admin', plan: 'pro', disabled: false },
    } as never);
    vi.mocked(checkRateLimit).mockResolvedValue({ ok: true, retryAfter: 0 });
    vi.mocked(isFirebaseAdminConfigured).mockReturnValue(true);
    vi.mocked(getAdminDb).mockReturnValue({} as never);
    vi.mocked(getWorkspaceForMember).mockResolvedValue({
      role: 'admin',
      workspace: { id: 'ws-1', orgId: 'org-1', quota: { confidentialOnly: false } },
    } as never);
  });

  afterEach(() => {
    delete process.env.ALLOW_LIVE_SCHEDULED_AI;
  });

  it('1A: executes a two-node workflow to terminal status, deduplicates retries, and keeps cancelled terminal', async () => {
    vi.mocked(getWorkflowDefById).mockResolvedValue({
      ...TWO_NODE_WF,
      workspaceId: 'ws-1',
      ownerUid: 'u-admin',
      triggerType: 'manual',
      status: 'active',
      createdAt: '2027-01-01T00:00:00Z',
      updatedAt: '2027-01-01T00:00:00Z',
    });
    vi.mocked(createWorkflowRun).mockResolvedValueOnce({
      id: 'run-1a',
      workflowId: TWO_NODE_WF.id,
      workspaceId: 'ws-1',
      ownerUid: 'u-admin',
      status: 'queued',
      completedNodeIds: [],
      currentStep: 0,
      checkpointState: {},
      createdAt: '2027-01-01T00:00:00Z',
      updatedAt: '2027-01-01T00:00:00Z',
      deduplicated: false,
    });
    vi.mocked(executeWorkflow).mockResolvedValueOnce({
      runId: 'run-1a',
      workflowId: TWO_NODE_WF.id,
      workflowVersion: 1,
      status: 'completed',
      actualCostUsd: 0,
      currency: 'USD',
      costStatus: 'policy_free_only',
      totalTokensUsed: 0,
      finalOutput: 'ok',
      nodeLogs: [
        {
          nodeId: 'n1',
          type: 'start',
          label: 'Start',
          status: 'ok',
          attempts: 1,
          tokensUsed: 0,
          latencyMs: 0,
          outputPreview: '',
        },
        {
          nodeId: 'n2',
          type: 'output',
          label: 'Done',
          status: 'ok',
          attempts: 1,
          tokensUsed: 0,
          latencyMs: 0,
          outputPreview: 'ok',
        },
      ],
      createdAt: '2027-01-01T00:00:00Z',
    });
    vi.mocked(finalizeWorkflowRunRecord).mockResolvedValueOnce({
      ok: true,
      run: {
        id: 'run-1a',
        workflowId: TWO_NODE_WF.id,
        workspaceId: 'ws-1',
        ownerUid: 'u-admin',
        status: 'completed',
        completedNodeIds: ['n1', 'n2'],
        currentStep: 2,
        checkpointState: { engineRunId: 'run-1a' },
        createdAt: '2027-01-01T00:00:00Z',
        updatedAt: '2027-01-01T00:00:01Z',
      },
    });

    const first = await startRunPost(
      jsonPost('https://astrasai.in/api/workflows/runs', {
        workflowId: TWO_NODE_WF.id,
        workspaceId: 'ws-1',
        idempotencyKey: 'idem-key-1',
      })
    );
    expect(first!.status).toBe(201);
    const firstBody = (await first!.json()) as {
      run: { status: string; completedNodeIds: string[] };
    };
    expect(firstBody.run.status).toBe('completed');
    expect(firstBody.run.completedNodeIds).toEqual(['n1', 'n2']);
    expect(appendWorkspaceAuditLog).toHaveBeenCalledTimes(1);

    // Duplicate idempotencyKey returns existing run (200) without re-running executeWorkflow
    vi.mocked(createWorkflowRun).mockResolvedValueOnce({
      id: 'run-1a',
      workflowId: TWO_NODE_WF.id,
      workspaceId: 'ws-1',
      ownerUid: 'u-admin',
      status: 'completed',
      completedNodeIds: ['n1', 'n2'],
      currentStep: 2,
      checkpointState: {},
      createdAt: '2027-01-01T00:00:00Z',
      updatedAt: '2027-01-01T00:00:01Z',
      deduplicated: true,
    });
    const dup = await startRunPost(
      jsonPost('https://astrasai.in/api/workflows/runs', {
        workflowId: TWO_NODE_WF.id,
        workspaceId: 'ws-1',
        idempotencyKey: 'idem-key-1',
      })
    );
    expect(dup!.status).toBe(200);
    expect(executeWorkflow).toHaveBeenCalledTimes(1);

    // Cancelled run stays strictly terminal on retry
    vi.mocked(createWorkflowRun).mockResolvedValueOnce({
      id: 'run-cancelled',
      workflowId: TWO_NODE_WF.id,
      workspaceId: 'ws-1',
      ownerUid: 'u-admin',
      status: 'cancelled',
      completedNodeIds: [],
      currentStep: 0,
      checkpointState: {},
      createdAt: '2027-01-01T00:00:00Z',
      updatedAt: '2027-01-01T00:00:01Z',
      deduplicated: true,
    });
    const retryCancelled = await startRunPost(
      jsonPost('https://astrasai.in/api/workflows/runs', {
        workflowId: TWO_NODE_WF.id,
        workspaceId: 'ws-1',
        idempotencyKey: 'idem-cancel',
      })
    );
    expect(retryCancelled!.status).toBe(200);
    expect(((await retryCancelled!.json()) as { run: { status: string } }).run.status).toBe(
      'cancelled'
    );
    expect(executeWorkflow).toHaveBeenCalledTimes(1);
  });

  it('1B: distinguishes omitted lookback (default 5) from explicit 0, defers cursor commit, and handles DST', async () => {
    expect(parseLookbackMinutes(null)).toEqual({ ok: true, value: 5 });
    expect(parseLookbackMinutes('')).toEqual({ ok: true, value: 5 });
    expect(parseLookbackMinutes('0')).toEqual({ ok: true, value: 0 });
    expect(parseLookbackMinutes('12')).toEqual({ ok: true, value: 12 });
    expect(parseLookbackMinutes('99')).toEqual({ ok: true, value: 15 });
    expect(parseLookbackMinutes('-1')).toEqual({ ok: false });
    expect(parseLookbackMinutes('abc')).toEqual({ ok: false });

    // Omitted lookback recovers a tick from 2 minutes earlier; explicit 0 does not.
    const twoMinLate = new Date('2027-01-04T09:02:00.000Z');
    expect(findDueCronBucketsSince('0 9 * * 1', 'UTC', twoMinLate, 5)).toEqual([
      '2027-01-04T09:00',
    ]);
    expect(findDueCronBucketsSince('0 9 * * 1', 'UTC', twoMinLate, 0)).toEqual([]);

    // DST spring-forward gap in America/New_York (2027-03-14 02:30 never exists)
    expect(isCronDue('30 2 * * *', 'America/New_York', new Date('2027-03-14T06:30:00.000Z'))).toBe(
      false
    );
    expect(isCronDue('30 2 * * *', 'America/New_York', new Date('2027-03-14T07:30:00.000Z'))).toBe(
      false
    );

    // DST fall-back overlap in America/New_York (2027-11-07 01:30 occurs at BOTH 05:30Z EDT and 06:30Z EST)
    const edtOccurrence = new Date('2027-11-07T05:30:00.000Z');
    const estOccurrence = new Date('2027-11-07T06:30:00.000Z');
    expect(isCronDue('30 1 * * *', 'America/New_York', edtOccurrence)).toBe(true);
    expect(isCronDue('30 1 * * *', 'America/New_York', estOccurrence)).toBe(true);
    expect(buildDeterministicCronRunId('sched-dst', '2027-11-07T05:30')).not.toBe(
      buildDeterministicCronRunId('sched-dst', '2027-11-07T06:30')
    );

    // Cursor commit is deferred when deferCommit=true
    let cursorWrites = 0;
    const fakeDb = {
      collection: () => ({
        doc: () => ({
          get: async () => ({ exists: false, data: () => undefined }),
          set: async () => {
            cursorWrites += 1;
          },
        }),
        where: () => ({
          orderBy: () => ({
            limit: () => ({
              startAfter: () => ({ get: async () => ({ empty: true, docs: [] }) }),
              get: async () => ({
                empty: false,
                docs: [{ id: 's1', data: () => ({ enabled: true }) }],
              }),
            }),
          }),
        }),
      }),
    } as unknown as FirebaseFirestore.Firestore;

    const scan = await scanEnabledSchedulesWithCursor({
      db: fakeDb,
      nowMs: 1_000,
      deferCommit: true,
    });
    expect(scan.docs).toHaveLength(1);
    expect(cursorWrites).toBe(0);
    await scan.commitCursor();
    expect(cursorWrites).toBe(1);
  });

  it('1C: defaults schedules to simulation mode and blocks live scheduling when policy disables it', async () => {
    const parsed = scheduleRuleSchema.parse({
      id: 's-default',
      name: 'Digest',
      cron: '0 9 * * 1',
      workflowId: 'tpl-technical-seo-audit',
    });
    expect(parsed.executionMode).toBe('simulation');

    // Mock Firestore doc for denied live schedule
    let persisted: Record<string, unknown> | undefined;
    const runRef = {
      get: async () => ({ exists: persisted !== undefined, data: () => persisted }),
      set: (d: Record<string, unknown>) => {
        persisted = structuredClone(d);
      },
      update: (d: Record<string, unknown>) => {
        persisted = structuredClone({ ...(persisted ?? {}), ...d });
      },
    };
    const fakeDb = {
      collection: () => ({ doc: () => runRef }),
      runTransaction: async <T>(fn: (tx: unknown) => Promise<T>) =>
        fn({
          get: () => runRef.get(),
          set: (_r: unknown, d: Record<string, unknown>) => runRef.set(d),
          update: (_r: unknown, d: Record<string, unknown>) => runRef.update(d),
        }),
    } as unknown as FirebaseFirestore.Firestore;

    const liveSchedule: CronScheduleDoc = {
      id: 's-live',
      name: 'Live Digest',
      cron: '0 9 * * 1',
      timezone: 'UTC',
      workflowId: 'tpl-technical-seo-audit',
      ownerUid: 'u-admin',
      workspaceId: 'ws-1',
      enabled: true,
      maxRetries: 1,
      executionMode: 'live',
    };
    const denied = await dispatchSingleCronRun({
      db: fakeDb,
      scheduleRef: { update: async () => {} } as unknown as FirebaseFirestore.DocumentReference,
      scheduleId: 's-live',
      schedule: liveSchedule,
      matchedBucket: '2027-01-04T09:00',
      nowMs: 10_000,
    });
    expect(denied.outcome).toBe('denied');
    expect(denied.reason).toBe('live_scheduling_disabled');
    expect(denied.executionMode).toBe('live');
    expect(denied.simulated).toBe(false);
    expect(executeWorkflow).not.toHaveBeenCalled();
  });

  it('1D: surfaces Firestore failure (503) on approval writeback, repairs idempotently on retry, and blocks cancelled runs', async () => {
    const runId = '11111111-1111-4111-a111-111111111111';
    vi.mocked(getWorkflowRunById).mockResolvedValue({
      id: runId,
      workflowId: TWO_NODE_WF.id,
      workspaceId: 'ws-1',
      ownerUid: 'editor-1',
      status: 'awaiting_approval',
      completedNodeIds: ['n1'],
      currentStep: 1,
      checkpointState: {},
      createdAt: '2027-01-01T00:00:00Z',
      updatedAt: '2027-01-01T00:00:00Z',
    });

    vi.mocked(executeWorkflow)
      .mockResolvedValueOnce({
        runId,
        workflowId: TWO_NODE_WF.id,
        workflowVersion: 1,
        status: 'completed',
        actualCostUsd: 0,
        currency: 'USD',
        costStatus: 'policy_free_only',
        totalTokensUsed: 0,
        finalOutput: 'approved',
        nodeLogs: [
          {
            nodeId: 'n1',
            type: 'start',
            label: 'Start',
            status: 'ok',
            attempts: 1,
            tokensUsed: 0,
            latencyMs: 0,
            outputPreview: '',
          },
        ],
        createdAt: '2027-01-01T00:00:00Z',
      })
      .mockResolvedValueOnce({
        runId,
        workflowId: TWO_NODE_WF.id,
        workflowVersion: 1,
        status: 'completed',
        deduplicated: true,
        actualCostUsd: 0,
        currency: 'USD',
        costStatus: 'policy_free_only',
        totalTokensUsed: 0,
        finalOutput: 'approved',
        nodeLogs: [
          {
            nodeId: 'n1',
            type: 'start',
            label: 'Start',
            status: 'ok',
            attempts: 1,
            tokensUsed: 0,
            latencyMs: 0,
            outputPreview: '',
          },
        ],
        createdAt: '2027-01-01T00:00:00Z',
      });

    // Inject Firestore failure after engine recorded decision -> MUST return 503 with reconciliationRequired
    vi.mocked(finalizeWorkflowRunRecord)
      .mockRejectedValueOnce(new Error('firestore unavailable'))
      .mockResolvedValueOnce({
        ok: true,
        run: {
          id: runId,
          workflowId: TWO_NODE_WF.id,
          workspaceId: 'ws-1',
          ownerUid: 'editor-1',
          status: 'completed',
          completedNodeIds: ['n1'],
          currentStep: 1,
          checkpointState: {},
          createdAt: '2027-01-01T00:00:00Z',
          updatedAt: '2027-01-01T00:00:02Z',
        },
      });

    const payload = {
      kind: 'workflow',
      decision: 'approved',
      workspaceId: 'ws-1',
      workflow: TWO_NODE_WF,
      dryRunNoLlm: true,
    };

    const failRes = await approvePost(
      jsonPost(`https://astrasai.in/api/approvals/${runId}/decision`, payload),
      { params: Promise.resolve({ runId }) }
    );
    expect(failRes!.status).toBe(503);
    expect(
      ((await failRes!.json()) as { reconciliationRequired: boolean }).reconciliationRequired
    ).toBe(true);

    // Retry repairs durable state cleanly (200) without re-executing
    const repairRes = await approvePost(
      jsonPost(`https://astrasai.in/api/approvals/${runId}/decision`, payload),
      { params: Promise.resolve({ runId }) }
    );
    expect(repairRes!.status).toBe(200);

    // Cancelled run MUST return 409 and never call executeWorkflow
    vi.mocked(getWorkflowRunById).mockResolvedValueOnce({
      id: runId,
      workflowId: TWO_NODE_WF.id,
      workspaceId: 'ws-1',
      ownerUid: 'editor-1',
      status: 'cancelled',
      completedNodeIds: [],
      currentStep: 0,
      checkpointState: {},
      createdAt: '2027-01-01T00:00:00Z',
      updatedAt: '2027-01-01T00:00:03Z',
    });
    const cancelledRes = await approvePost(
      jsonPost(`https://astrasai.in/api/approvals/${runId}/decision`, payload),
      { params: Promise.resolve({ runId }) }
    );
    expect(cancelledRes!.status).toBe(409);
    expect(executeWorkflow).toHaveBeenCalledTimes(2);
  });

  it('1A recovery: resumes interrupted queued runs, reconciles post-execution persistence failure once, and preserves active locks', async () => {
    vi.mocked(getWorkflowDefById).mockResolvedValue({
      ...TWO_NODE_WF,
      workspaceId: 'ws-1',
      ownerUid: 'u-admin',
      triggerType: 'manual',
      status: 'active',
      createdAt: '2027-01-01T00:00:00Z',
      updatedAt: '2027-01-01T00:00:00Z',
    });

    // Case 1: Request died after creating 'queued' doc; replay with same key resumes & completes.
    vi.mocked(createWorkflowRun).mockResolvedValueOnce({
      id: 'run-interrupted',
      workflowId: TWO_NODE_WF.id,
      workspaceId: 'ws-1',
      ownerUid: 'u-admin',
      status: 'queued',
      completedNodeIds: [],
      currentStep: 0,
      checkpointState: {},
      createdAt: '2027-01-01T00:00:00Z',
      updatedAt: '2027-01-01T00:00:00Z',
      deduplicated: true,
    });
    vi.mocked(executeWorkflow).mockResolvedValueOnce({
      runId: 'run-interrupted',
      workflowId: TWO_NODE_WF.id,
      workflowVersion: 1,
      status: 'completed',
      actualCostUsd: 0,
      currency: 'USD',
      costStatus: 'policy_free_only',
      totalTokensUsed: 0,
      finalOutput: 'ok',
      nodeLogs: [
        {
          nodeId: 'n1',
          type: 'start',
          label: 'Start',
          status: 'ok',
          attempts: 1,
          tokensUsed: 0,
          latencyMs: 0,
          outputPreview: '',
        },
      ],
      createdAt: '2027-01-01T00:00:00Z',
    });
    vi.mocked(finalizeWorkflowRunRecord).mockResolvedValueOnce({
      ok: true,
      run: {
        id: 'run-interrupted',
        workflowId: TWO_NODE_WF.id,
        workspaceId: 'ws-1',
        ownerUid: 'u-admin',
        status: 'completed',
        completedNodeIds: ['n1'],
        currentStep: 1,
        checkpointState: { engineRunId: 'run-interrupted' },
        createdAt: '2027-01-01T00:00:00Z',
        updatedAt: '2027-01-01T00:00:01Z',
      },
    });

    const resumed = await startRunPost(
      jsonPost('https://astrasai.in/api/workflows/runs', {
        workflowId: TWO_NODE_WF.id,
        workspaceId: 'ws-1',
        idempotencyKey: 'idem-interrupted',
      })
    );
    expect(resumed!.status).toBe(200);
    const resumedBody = (await resumed!.json()) as {
      run: { status: string };
      reconciled?: boolean;
    };
    expect(resumedBody.run.status).toBe('completed');
    expect(resumedBody.reconciled).toBe(true);

    // Case 2: Execution succeeds, final Firestore write throws (503); replay reconciles via cached receipt (deduplicated).
    const cachedResult = {
      runId: 'run-persist-fail',
      workflowId: TWO_NODE_WF.id,
      workflowVersion: 1,
      status: 'completed' as const,
      actualCostUsd: 0,
      currency: 'USD' as const,
      costStatus: 'policy_free_only' as const,
      totalTokensUsed: 0,
      finalOutput: 'ok',
      nodeLogs: [
        {
          nodeId: 'n1',
          type: 'start' as const,
          label: 'Start',
          status: 'ok' as const,
          attempts: 1,
          tokensUsed: 0,
          latencyMs: 0,
          outputPreview: '',
        },
      ],
      createdAt: '2027-01-01T00:00:00Z',
    };
    vi.mocked(createWorkflowRun)
      .mockResolvedValueOnce({
        id: 'run-persist-fail',
        workflowId: TWO_NODE_WF.id,
        workspaceId: 'ws-1',
        ownerUid: 'u-admin',
        status: 'queued',
        completedNodeIds: [],
        currentStep: 0,
        checkpointState: {},
        createdAt: '2027-01-01T00:00:00Z',
        updatedAt: '2027-01-01T00:00:00Z',
        deduplicated: false,
      })
      .mockResolvedValueOnce({
        id: 'run-persist-fail',
        workflowId: TWO_NODE_WF.id,
        workspaceId: 'ws-1',
        ownerUid: 'u-admin',
        status: 'queued',
        completedNodeIds: [],
        currentStep: 0,
        checkpointState: {},
        createdAt: '2027-01-01T00:00:00Z',
        updatedAt: '2027-01-01T00:00:00Z',
        deduplicated: true,
      });
    vi.mocked(executeWorkflow)
      .mockResolvedValueOnce(cachedResult)
      .mockResolvedValueOnce({ ...cachedResult, deduplicated: true });
    vi.mocked(finalizeWorkflowRunRecord)
      .mockRejectedValueOnce(new Error('firestore write timeout'))
      .mockResolvedValueOnce({
        ok: true,
        run: {
          id: 'run-persist-fail',
          workflowId: TWO_NODE_WF.id,
          workspaceId: 'ws-1',
          ownerUid: 'u-admin',
          status: 'completed',
          completedNodeIds: ['n1'],
          currentStep: 1,
          checkpointState: { engineRunId: 'run-persist-fail' },
          createdAt: '2027-01-01T00:00:00Z',
          updatedAt: '2027-01-01T00:00:02Z',
        },
      });

    const firstAttempt = await startRunPost(
      jsonPost('https://astrasai.in/api/workflows/runs', {
        workflowId: TWO_NODE_WF.id,
        workspaceId: 'ws-1',
        idempotencyKey: 'idem-persist-fail',
      })
    );
    expect(firstAttempt!.status).toBe(503);
    expect(
      ((await firstAttempt!.json()) as { reconciliationRequired: boolean }).reconciliationRequired
    ).toBe(true);

    const replayAttempt = await startRunPost(
      jsonPost('https://astrasai.in/api/workflows/runs', {
        workflowId: TWO_NODE_WF.id,
        workspaceId: 'ws-1',
        idempotencyKey: 'idem-persist-fail',
      })
    );
    expect(replayAttempt!.status).toBe(200);
    const replayBody = (await replayAttempt!.json()) as {
      run: { status: string };
      execution?: { deduplicated?: boolean };
      reconciled?: boolean;
    };
    expect(replayBody.run.status).toBe('completed');
    expect(replayBody.execution?.deduplicated).toBe(true);
    expect(replayBody.reconciled).toBe(true);

    // Case 3: Concurrent active lock returns 409 without overwriting the run as failed.
    vi.mocked(createWorkflowRun).mockResolvedValueOnce({
      id: 'run-locked',
      workflowId: TWO_NODE_WF.id,
      workspaceId: 'ws-1',
      ownerUid: 'u-admin',
      status: 'running',
      completedNodeIds: [],
      currentStep: 0,
      checkpointState: {},
      createdAt: '2027-01-01T00:00:00Z',
      updatedAt: '2027-01-01T00:00:00Z',
      deduplicated: true,
    });
    vi.mocked(executeWorkflow).mockResolvedValueOnce({
      runId: 'run-locked',
      workflowId: TWO_NODE_WF.id,
      workflowVersion: 1,
      status: 'failed',
      conflict: true,
      failureReason: 'conflict',
      actualCostUsd: 0,
      currency: 'USD',
      costStatus: 'policy_free_only',
      totalTokensUsed: 0,
      finalOutput: 'in progress',
      nodeLogs: [],
      createdAt: '2027-01-01T00:00:00Z',
    });
    const conflictRes = await startRunPost(
      jsonPost('https://astrasai.in/api/workflows/runs', {
        workflowId: TWO_NODE_WF.id,
        workspaceId: 'ws-1',
        idempotencyKey: 'idem-locked',
      })
    );
    expect(conflictRes!.status).toBe(409);
    expect(finalizeWorkflowRunRecord).toHaveBeenCalledTimes(3); // NOT called for conflict
  });
});
