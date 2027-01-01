import { afterEach, describe, expect, it, vi } from 'vitest';
import { POST } from '@/app/api/workflows/runs/route';
import { requireActiveUser } from '@/lib/auth/authorize';
import { checkRateLimit } from '@/lib/security/rateLimit';
import {
  createWorkflowRun,
  finalizeWorkflowRunRecord,
  getWorkflowDefById,
} from '@/lib/v4/workflowStore';
import { executeWorkflow } from '@/lib/workflows/engine';
import { appendWorkspaceAuditLog } from '@/lib/workspace/auditLog';
import { getWorkspaceForMember } from '@/lib/workspace/store';

vi.mock('@/lib/auth/authorize', () => ({ requireActiveUser: vi.fn() }));
vi.mock('@/lib/security/rateLimit', () => ({ checkRateLimit: vi.fn() }));
vi.mock('@/lib/workspace/store', () => ({ getWorkspaceForMember: vi.fn() }));
vi.mock('@/lib/workspace/auditLog', () => ({ appendWorkspaceAuditLog: vi.fn() }));
vi.mock('@/lib/workflows/engine', () => ({ executeWorkflow: vi.fn() }));
vi.mock('@/lib/v4/workflowStore', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/v4/workflowStore')>();
  return {
    ...actual,
    getWorkflowDefById: vi.fn(),
    createWorkflowRun: vi.fn(),
    finalizeWorkflowRunRecord: vi.fn(),
  };
});

function makeReq(body: unknown) {
  return new Request('https://astrasai.in/api/workflows/runs', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      origin: 'https://astrasai.in',
    },
    body: JSON.stringify(body),
  });
}

describe('P2: POST /api/workflows/runs (workflow_defs -> workflow_runs linkage)', () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it('denies workspace viewers with 403 before starting a run', async () => {
    vi.mocked(requireActiveUser).mockResolvedValue({
      user: { uid: 'u-viewer', email: 'v@example.com', role: 'user', plan: 'free' },
    } as never);
    vi.mocked(checkRateLimit).mockResolvedValue({ ok: true, retryAfter: 0 });
    vi.mocked(getWorkspaceForMember).mockResolvedValue({
      role: 'viewer',
      workspace: { id: 'ws-1', orgId: 'org-1', name: 'Team' },
    } as never);

    const res = await POST(makeReq({ workflowId: 'tpl-technical-seo-audit', workspaceId: 'ws-1' }));
    expect(res?.status).toBe(403);
    expect(createWorkflowRun).not.toHaveBeenCalled();
  });

  it('returns 404 when a saved definition belongs to a different workspace', async () => {
    vi.mocked(requireActiveUser).mockResolvedValue({
      user: { uid: 'u-editor', email: 'e@example.com', role: 'user', plan: 'free' },
    } as never);
    vi.mocked(checkRateLimit).mockResolvedValue({ ok: true, retryAfter: 0 });
    vi.mocked(getWorkspaceForMember).mockResolvedValue({
      role: 'editor',
      workspace: { id: 'ws-1', orgId: 'org-1', name: 'Team 1' },
    } as never);
    vi.mocked(getWorkflowDefById).mockResolvedValue({
      id: 'wf-other',
      workspaceId: 'ws-2',
      ownerUid: 'u-other',
      name: 'Other Team Flow',
      description: '',
      version: 1,
      nodes: [],
      edges: [],
      triggerType: 'manual',
      status: 'active',
      createdAt: '2026-12-29T00:00:00Z',
      updatedAt: '2026-12-29T00:00:00Z',
    });

    const res = await POST(makeReq({ workflowId: 'wf-other', workspaceId: 'ws-1' }));
    expect(res?.status).toBe(404);
    expect(createWorkflowRun).not.toHaveBeenCalled();
  });

  it('creates a persisted workflow_run (201) from a valid built-in template', async () => {
    vi.mocked(requireActiveUser).mockResolvedValue({
      user: { uid: 'u-editor', email: 'e@example.com', role: 'user', plan: 'free' },
    } as never);
    vi.mocked(checkRateLimit).mockResolvedValue({ ok: true, retryAfter: 0 });
    vi.mocked(getWorkspaceForMember).mockResolvedValue({
      role: 'editor',
      workspace: { id: 'ws-1', orgId: 'org-1', name: 'Team 1', quota: { confidentialOnly: false } },
    } as never);
    vi.mocked(createWorkflowRun).mockResolvedValue({
      id: 'run-123',
      workflowId: 'tpl-technical-seo-audit',
      workspaceId: 'ws-1',
      ownerUid: 'u-editor',
      status: 'queued',
      completedNodeIds: [],
      currentStep: 0,
      checkpointState: {},
      createdAt: '2026-12-29T00:00:00Z',
      updatedAt: '2026-12-29T00:00:00Z',
      deduplicated: false,
    });
    vi.mocked(executeWorkflow).mockResolvedValue({
      runId: 'run-123',
      workflowId: 'tpl-technical-seo-audit',
      workflowVersion: 1,
      status: 'completed',
      actualCostUsd: 0,
      currency: 'USD',
      costStatus: 'policy_free_only',
      totalTokensUsed: 0,
      finalOutput: 'ok',
      nodeLogs: [],
      createdAt: '2026-12-29T00:00:00Z',
    });
    vi.mocked(finalizeWorkflowRunRecord).mockResolvedValue({
      ok: true,
      run: {
        id: 'run-123',
        workflowId: 'tpl-technical-seo-audit',
        workspaceId: 'ws-1',
        ownerUid: 'u-editor',
        status: 'completed',
        completedNodeIds: [],
        currentStep: 0,
        checkpointState: {},
        createdAt: '2026-12-29T00:00:00Z',
        updatedAt: '2026-12-29T00:00:00Z',
      },
    });

    let auditResolved = false;
    vi.mocked(appendWorkspaceAuditLog).mockImplementation(async () => {
      await Promise.resolve();
      auditResolved = true;
      return null;
    });

    const res = await POST(makeReq({ workflowId: 'tpl-technical-seo-audit', workspaceId: 'ws-1' }));
    expect(res?.status).toBe(201);
    expect(auditResolved).toBe(true);
    expect(appendWorkspaceAuditLog).toHaveBeenCalledTimes(1);
    const data = (await res!.json()) as { run?: { id?: string }; waves?: string[][] };
    expect(data.run?.id).toBe('run-123');
    expect(Array.isArray(data.waves)).toBe(true);
    expect(data.waves!.length).toBeGreaterThan(0);
  });
});
