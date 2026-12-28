import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  isGlobalAiKillSwitchActive,
  isProviderDisabledByKillSwitch,
  reserveModelCall,
  reserveProviderCall,
  resetInMemoryProviderBudgets,
  resolveCostStatus,
} from '@/lib/security/providerBudget';
import {
  acquirePersistentLock,
  clearLocalPersistentState,
  releasePersistentLock,
} from '@/lib/security/persistentState';
import { clearWorkflowIdempotencyCache, executeWorkflow } from '@/lib/workflows/engine';
import { WORKFLOW_TEMPLATES } from '@/lib/workflows/templates';
import { GET as workspaceMetricsGet } from '@/app/api/workspaces/[workspaceId]/metrics/route';
import { POST as approvalDecisionPost } from '@/app/api/approvals/[runId]/decision/route';
import { POST as workflowRunPost } from '@/app/api/workflows/run/route';
import { upsertWorkspaceMember } from '@/lib/workspace/store';
import * as adminModule from '@/lib/firebase/admin';

vi.mock('@/lib/auth/session', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/auth/session')>();
  return { ...actual, getOptionalAuthUser: vi.fn() };
});

vi.mock('@/lib/system/settings', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/system/settings')>();
  return {
    ...actual,
    getSystemSettings: vi.fn().mockResolvedValue({ featureFlags: { workflow_studio: true } }),
    isFeatureEnabled: vi.fn().mockReturnValue(true),
  };
});

import { getOptionalAuthUser } from '@/lib/auth/session';

const adminUser = {
  uid: 'admin-1',
  email: 'admin@example.com',
  displayName: 'Admin',
  photoURL: '',
  phone: '',
  company: '',
  useCase: '',
  industry: '',
  onboardingCompleted: true,
  disabled: false,
  role: 'admin' as const,
  plan: 'pro' as const,
  tier: 'admin' as const,
};

describe('Sprint B2 security deltas', () => {
  beforeEach(() => {
    vi.unstubAllEnvs();
    resetInMemoryProviderBudgets();
    clearWorkflowIdempotencyCache();
    clearLocalPersistentState();
    vi.mocked(getOptionalAuthUser).mockResolvedValue(null);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('F-02: rejects idempotency key reuse with a different payload (conflict) and blocks concurrent locks', async () => {
    const tpl = WORKFLOW_TEMPLATES[1];
    const first = await executeWorkflow({
      workflow: tpl,
      inputText: 'Original payload A.',
      requestId: 'b2-1',
      userId: 'u1',
      idempotencyKey: 'payload-hash-key',
      dryRunNoLlm: true,
    });
    expect(first.status).toBe('completed');

    const conflict = await executeWorkflow({
      workflow: tpl,
      inputText: 'Tampered payload B.',
      requestId: 'b2-2',
      userId: 'u1',
      idempotencyKey: 'payload-hash-key',
      dryRunNoLlm: true,
    });
    expect(conflict.status).toBe('failed');
    expect(conflict.conflict).toBe(true);

    const lock1 = await acquirePersistentLock('lock:test', 'owner-1', 30);
    const lock2 = await acquirePersistentLock('lock:test', 'owner-2', 30);
    expect(lock1).toEqual({ ok: true, acquired: true });
    expect(lock2).toEqual({ ok: true, acquired: false });

    // Wrong owner token must NOT release owner-1's lock (F-02)
    await releasePersistentLock('lock:test', 'owner-2');
    const stillHeld = await acquirePersistentLock('lock:test', 'owner-3', 30);
    expect(stillHeld).toEqual({ ok: true, acquired: false });

    // Correct owner token releases cleanly
    await releasePersistentLock('lock:test', 'owner-1');
    const reacquired = await acquirePersistentLock('lock:test', 'owner-3', 30);
    expect(reacquired).toEqual({ ok: true, acquired: true });
  });

  it('F-03: rejects approvalDecision directly on /api/workflows/run and rejects replay on /api/approvals/[runId]/decision', async () => {
    const tpl = WORKFLOW_TEMPLATES[0];
    vi.mocked(getOptionalAuthUser).mockResolvedValue(adminUser);

    const directBypass = await workflowRunPost(
      new Request('https://astrasai.in/api/workflows/run', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://astrasai.in',
        },
        body: JSON.stringify({
          workflow: tpl,
          inputText: 'Bypass attempt',
          approvalDecision: 'approved',
          dryRunNoLlm: true,
        }),
      })
    );
    expect(directBypass?.status).toBe(400);

    const paused = await executeWorkflow({
      workflow: tpl,
      inputText: 'Growth hit 42% in 2026.',
      requestId: 'b2-pause',
      userId: adminUser.uid,
      dryRunNoLlm: true,
    });
    expect(paused.status).toBe('awaiting_approval');

    const approve1 = await approvalDecisionPost(
      new Request(`https://astrasai.in/api/approvals/${paused.runId}/decision`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://astrasai.in',
        },
        body: JSON.stringify({
          kind: 'workflow',
          decision: 'approved',
          workflow: tpl,
          dryRunNoLlm: true,
        }),
      }),
      { params: Promise.resolve({ runId: paused.runId }) }
    );
    expect(approve1?.status).toBe(200);

    const replay = await approvalDecisionPost(
      new Request(`https://astrasai.in/api/approvals/${paused.runId}/decision`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://astrasai.in',
        },
        body: JSON.stringify({
          kind: 'workflow',
          decision: 'approved',
          workflow: tpl,
          dryRunNoLlm: true,
        }),
      }),
      { params: Promise.resolve({ runId: paused.runId }) }
    );
    expect(replay?.status).toBe(409);
  });

  it('F-01/F-05: enforces global/provider kill switches and reports explicit costStatus', async () => {
    vi.stubEnv('ALLOW_PAID_INFERENCE', 'false');
    expect(resolveCostStatus()).toBe('policy_free_only');
    vi.stubEnv('ALLOW_PAID_INFERENCE', 'true');
    expect(resolveCostStatus()).toBe('unknown');

    vi.stubEnv('AI_DISABLED_PROVIDERS', 'groq, openrouter');
    expect(isProviderDisabledByKillSwitch('groq')).toBe(true);
    expect(isProviderDisabledByKillSwitch('gemini')).toBe(false);
    const blocked = await reserveProviderCall('groq', undefined, 1, {
      model: 'openai/gpt-oss-20b',
    });
    expect(blocked.ok).toBe(false);
    expect(blocked.reason).toBe('maintenance');

    vi.stubEnv('AI_GLOBAL_KILL_SWITCH', 'true');
    expect(isGlobalAiKillSwitchActive()).toBe(true);
    const globalBlocked = await reserveModelCall('gemini', 'gemini-3.5-flash-lite');
    expect(globalBlocked.ok).toBe(false);
    expect(globalBlocked.reason).toBe('maintenance');
  });

  it('F-04: rejects unauthenticated access to workspace-scoped metrics', async () => {
    const res = await workspaceMetricsGet(
      new Request('https://astrasai.in/api/workspaces/ws-1/metrics'),
      { params: Promise.resolve({ workspaceId: 'ws-1' }) }
    );
    expect(res?.status).toBe(401);
  });

  it('SEC-03: blocks workspace admin from demoting a peer admin inside transaction', async () => {
    const wsDoc = {
      id: 'ws-1',
      orgId: 'org-1',
      name: 'Alpha',
      slug: 'alpha',
      ownerUid: 'owner-1',
      description: '',
      quota: { maxDailyRuns: 30, maxMembers: 5, maxKnowledgeChunks: 60, confidentialOnly: false },
      createdAt: '2026-12-27T00:00:00.000Z',
      updatedAt: '2026-12-27T00:00:00.000Z',
      auditSeq: 1,
      auditLastHash: '0'.repeat(64),
    };
    const docs = new Map<string, Record<string, unknown>>([
      ['workspaces/ws-1', wsDoc],
      [
        'workspace_members/ws-1__admin-a',
        { userId: 'admin-a', role: 'admin', email: 'a@example.com' },
      ],
      [
        'workspace_members/ws-1__admin-b',
        { userId: 'admin-b', role: 'admin', email: 'b@example.com' },
      ],
    ]);
    const fakeDb = {
      collection: (name: string) => ({
        doc: (id: string) => ({ path: `${name}/${id}` }),
        where: () => ({
          count: () => ({ path: 'count' }),
        }),
      }),
      runTransaction: async <T>(
        fn: (tx: {
          get: (ref: { path: string }) => Promise<{
            exists: boolean;
            data: () => Record<string, unknown>;
          }>;
          set: ReturnType<typeof vi.fn>;
          update: ReturnType<typeof vi.fn>;
        }) => Promise<T>
      ) =>
        fn({
          get: async (ref: { path: string }) => {
            if (ref.path === 'count') {
              return { exists: true, data: () => ({ count: 3 }) };
            }
            const data = docs.get(ref.path);
            return { exists: Boolean(data), data: () => data ?? {} };
          },
          set: vi.fn(),
          update: vi.fn(),
        }),
    };
    vi.spyOn(adminModule, 'getAdminDb').mockReturnValue(
      fakeDb as unknown as ReturnType<typeof adminModule.getAdminDb>
    );

    const peerDemote = await upsertWorkspaceMember({
      workspace: wsDoc,
      actorUid: 'admin-a',
      actorEmail: 'a@example.com',
      userId: 'admin-b',
      email: 'b@example.com',
      role: 'viewer',
    });
    expect(peerDemote).toMatchObject({ ok: false, status: 403 });
  });

  it('SEC-01: returns 404 for unknown approval runId on /api/approvals/[runId]/decision', async () => {
    vi.mocked(getOptionalAuthUser).mockResolvedValue(adminUser);
    const res = await approvalDecisionPost(
      new Request(
        'https://astrasai.in/api/approvals/11111111-1111-4111-8111-111111111111/decision',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Origin: 'https://astrasai.in',
          },
          body: JSON.stringify({
            kind: 'workflow',
            decision: 'approved',
            workflow: WORKFLOW_TEMPLATES[0],
            dryRunNoLlm: true,
          }),
        }
      ),
      { params: Promise.resolve({ runId: '11111111-1111-4111-8111-111111111111' }) }
    );
    expect(res?.status).toBe(404);
  });
});
