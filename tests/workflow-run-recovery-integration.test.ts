import { beforeEach, describe, expect, it, vi } from 'vitest';
import { POST as startRunPost } from '@/app/api/workflows/runs/route';
import { requireActiveUser } from '@/lib/auth/authorize';
import { getAdminDb } from '@/lib/firebase/admin';
import { checkRateLimit } from '@/lib/security/rateLimit';
import { clearWorkflowIdempotencyCache } from '@/lib/workflows/engine';
import { getWorkflowDefById, WORKFLOW_RUNS_COLLECTION } from '@/lib/v4/workflowStore';
import { getWorkspaceForMember } from '@/lib/workspace/store';

vi.mock('@/lib/auth/authorize', () => ({ requireActiveUser: vi.fn() }));
vi.mock('@/lib/security/rateLimit', () => ({ checkRateLimit: vi.fn() }));
vi.mock('@/lib/firebase/admin', () => ({ getAdminDb: vi.fn() }));
vi.mock('@/lib/workspace/store', () => ({ getWorkspaceForMember: vi.fn() }));
vi.mock('@/lib/workspace/auditLog', () => ({ appendWorkspaceAuditLog: vi.fn() }));
vi.mock('@/lib/v4/workflowStore', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/v4/workflowStore')>();
  return {
    ...actual,
    getWorkflowDefById: vi.fn(),
  };
});

function createInMemoryRunDb(options?: { failNextUpdate?: () => boolean }) {
  const docs = new Map<string, Record<string, unknown>>();
  const makeRef = (id: string) => ({
    id,
    get: async () => ({
      id,
      exists: docs.has(id),
      data: () => (docs.has(id) ? structuredClone(docs.get(id)) : undefined),
    }),
    set: async (data: Record<string, unknown>) => {
      docs.set(id, structuredClone(data));
    },
    update: async (data: Record<string, unknown>) => {
      if (options?.failNextUpdate?.()) {
        throw new Error('simulated firestore persistence failure');
      }
      const prev = docs.get(id);
      if (!prev) throw new Error(`Missing ${id}`);
      docs.set(id, structuredClone({ ...prev, ...data }));
    },
  });
  const db = {
    collection: (name: string) => {
      if (name !== WORKFLOW_RUNS_COLLECTION) {
        return { doc: makeRef };
      }
      return { doc: makeRef };
    },
    runTransaction: async <T>(
      fn: (tx: {
        get: (r: ReturnType<typeof makeRef>) => Promise<unknown>;
        set: (r: ReturnType<typeof makeRef>, d: Record<string, unknown>) => void;
        update: (r: ReturnType<typeof makeRef>, d: Record<string, unknown>) => void;
      }) => Promise<T>
    ): Promise<T> => {
      const ops: Array<() => Promise<void>> = [];
      const tx = {
        get: (r: ReturnType<typeof makeRef>) => r.get(),
        set: (r: ReturnType<typeof makeRef>, d: Record<string, unknown>) => {
          ops.push(() => r.set(d));
        },
        update: (r: ReturnType<typeof makeRef>, d: Record<string, unknown>) => {
          ops.push(() => r.update(d));
        },
      };
      const out = await fn(tx);
      for (const op of ops) await op();
      return out;
    },
  };
  return { db: db as unknown as FirebaseFirestore.Firestore, docs };
}

function postRun(body: Record<string, unknown>) {
  return new Request('https://astrasai.in/api/workflows/runs', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', origin: 'https://astrasai.in' },
    body: JSON.stringify(body),
  });
}

const TWO_NODE_DEF = {
  id: 'wf-real-recovery',
  workspaceId: 'ws-1',
  ownerUid: 'u-editor',
  name: 'Real Recovery Flow',
  description: '',
  version: 1,
  triggerType: 'manual' as const,
  status: 'active' as const,
  nodes: [
    { id: 'n1', type: 'start' as const, position: { x: 0, y: 0 }, data: { label: 'Start' } },
    { id: 'n2', type: 'output' as const, position: { x: 200, y: 0 }, data: { label: 'Done' } },
  ],
  edges: [{ id: 'e1', source: 'n1', target: 'n2' }],
  createdAt: '2027-01-01T00:00:00Z',
  updatedAt: '2027-01-01T00:00:00Z',
};

describe('1A Real-Engine Recovery Integration (POST /api/workflows/runs + executeWorkflow)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearWorkflowIdempotencyCache();
    vi.mocked(requireActiveUser).mockResolvedValue({
      user: {
        uid: 'u-editor',
        email: 'e@example.com',
        role: 'user',
        plan: 'free',
        disabled: false,
      },
    } as never);
    vi.mocked(checkRateLimit).mockResolvedValue({ ok: true, retryAfter: 0 });
    vi.mocked(getWorkspaceForMember).mockResolvedValue({
      role: 'editor',
      workspace: { id: 'ws-1', orgId: 'org-1', quota: { confidentialOnly: false } },
    } as never);
    vi.mocked(getWorkflowDefById).mockResolvedValue(TWO_NODE_DEF);
  });

  it('recovers when interrupted after creating queued record and reconciles without duplicate execution after final write failure', async () => {
    let failUpdateOnce = false;
    const { db, docs } = createInMemoryRunDb({
      failNextUpdate: () => {
        if (failUpdateOnce) {
          failUpdateOnce = false;
          return true;
        }
        return false;
      },
    });
    vi.mocked(getAdminDb).mockReturnValue(db);

    // Scenario 1: Interrupted right after durable queued creation (execute: false simulates crash before engine ran).
    const enqueueOnly = await startRunPost(
      postRun({
        workflowId: TWO_NODE_DEF.id,
        workspaceId: 'ws-1',
        idempotencyKey: 'key-crash-after-create',
        execute: false,
      })
    );
    expect(enqueueOnly!.status).toBe(201);
    const createdId = ((await enqueueOnly!.json()) as { run: { id: string; status: string } }).run
      .id;
    expect(docs.get(createdId)?.status).toBe('queued');

    // Replay with same key executes the REAL engine once and transitions to completed.
    const replay1 = await startRunPost(
      postRun({
        workflowId: TWO_NODE_DEF.id,
        workspaceId: 'ws-1',
        idempotencyKey: 'key-crash-after-create',
      })
    );
    expect(replay1!.status).toBe(200);
    const body1 = (await replay1!.json()) as {
      run: { id: string; status: string; completedNodeIds: string[] };
      reconciled?: boolean;
      execution?: { runId: string; deduplicated?: boolean };
    };
    expect(body1.run.id).toBe(createdId);
    expect(body1.run.status).toBe('completed');
    expect(body1.run.completedNodeIds).toEqual(['n1', 'n2']);
    expect(body1.reconciled).toBe(true);
    expect(body1.execution?.deduplicated).toBeUndefined(); // ran once here
    expect(docs.get(createdId)?.status).toBe('completed');

    // Scenario 2: Engine completes once, then Firestore final update throws -> 503.
    failUpdateOnce = true;
    const firstTry = await startRunPost(
      postRun({
        workflowId: TWO_NODE_DEF.id,
        workspaceId: 'ws-1',
        idempotencyKey: 'key-fail-after-exec',
      })
    );
    expect(firstTry!.status).toBe(503);
    const failBody = (await firstTry!.json()) as {
      reconciliationRequired: boolean;
      runId: string;
    };
    expect(failBody.reconciliationRequired).toBe(true);
    expect(docs.get(failBody.runId)?.status).toBe('queued'); // still queued until reconciled

    // Replay with same key hits engine idempotency receipt (deduplicated: true) and repairs Firestore!
    const reconcile = await startRunPost(
      postRun({
        workflowId: TWO_NODE_DEF.id,
        workspaceId: 'ws-1',
        idempotencyKey: 'key-fail-after-exec',
      })
    );
    expect(reconcile!.status).toBe(200);
    const recBody = (await reconcile!.json()) as {
      run: { id: string; status: string };
      execution?: { deduplicated?: boolean };
      reconciled?: boolean;
    };
    expect(recBody.run.id).toBe(failBody.runId);
    expect(recBody.run.status).toBe('completed');
    expect(recBody.execution?.deduplicated).toBe(true); // effect occurred ONCE
    expect(recBody.reconciled).toBe(true);
    expect(docs.get(failBody.runId)?.status).toBe('completed');
  });
});
