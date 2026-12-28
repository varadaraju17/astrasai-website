import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  requireActiveUser: vi.fn(),
  getSystemSettings: vi.fn(),
  isSkillEnabled: vi.fn(),
  checkRateLimit: vi.fn(),
  getWorkspaceForMember: vi.fn(),
  deleteRagWidgetCascade: vi.fn(),
  getAdminDb: vi.fn(),
}));

vi.mock('@/lib/auth/authorize', () => ({ requireActiveUser: mocks.requireActiveUser }));
vi.mock('@/lib/system/settings', () => ({
  getSystemSettings: mocks.getSystemSettings,
  isSkillEnabled: mocks.isSkillEnabled,
}));
vi.mock('@/lib/security/rateLimit', () => ({
  checkRateLimit: mocks.checkRateLimit,
  getUtcDayBucket: () => '2026-12-28',
}));
vi.mock('@/lib/security/providerBudget', () => ({
  checkAutoMaintenance: async () => ({ underMaintenance: false }),
  formatMaintenanceResponse: () => ({ error: 'maintenance' }),
  reserveProviderCall: async () => ({ ok: true, retryAfter: 0 }),
}));
vi.mock('@/lib/security/http', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/security/http')>();
  return { ...actual, isAllowedOrigin: () => true };
});
vi.mock('@/lib/workspace/store', () => ({ getWorkspaceForMember: mocks.getWorkspaceForMember }));
vi.mock('@/lib/firebase/admin', () => ({ getAdminDb: mocks.getAdminDb }));
vi.mock('@/lib/agent/rag/firestoreVectorStore', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/agent/rag/firestoreVectorStore')>();
  return { ...actual, deleteRagWidgetCascade: mocks.deleteRagWidgetCascade };
});

import { POST as searchPost } from '@/app/api/tools/rag-search/route';
import { DELETE as widgetDelete, POST as widgetPost } from '@/app/api/tools/rag-widgets/route';

function makeDb(
  wsData: Record<string, unknown> | null,
  widgetData: Record<string, unknown> | null = null
) {
  return {
    collection: (name: string) => ({
      doc: () => ({
        get: async () => {
          if (name === 'rag_workspaces') {
            return { exists: wsData !== null, data: () => wsData };
          }
          if (name === 'rag_widgets') {
            return { exists: widgetData !== null, data: () => widgetData };
          }
          return { exists: false, data: () => null };
        },
      }),
    }),
  };
}

describe('Two-user cross-workspace enterprise RAG isolation (search & widgets)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireActiveUser.mockResolvedValue({
      user: { uid: 'user-b', email: 'b@example.com', role: 'user', plan: 'free' },
      response: null,
    });
    mocks.getSystemSettings.mockResolvedValue({});
    mocks.isSkillEnabled.mockReturnValue(true);
    mocks.checkRateLimit.mockResolvedValue({ ok: true, retryAfter: 0 });
  });

  it('denies non-member (user-b) from searching user-a enterprise-linked KB (404)', async () => {
    mocks.getAdminDb.mockReturnValue(
      makeDb({ userId: 'user-a', enterpriseWorkspaceId: 'ws-ent-a' })
    );
    mocks.getWorkspaceForMember.mockResolvedValue(null);

    const res = await searchPost(
      new Request('http://localhost/api/tools/rag-search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ workspaceId: 'rag-a', query: 'pricing' }),
      })
    );
    expect(res.status).toBe(404);
  });

  it('denies viewer (user-b) from creating or deleting widgets on enterprise-linked KB (403)', async () => {
    mocks.getAdminDb.mockReturnValue(
      makeDb(
        { userId: 'user-a', enterpriseWorkspaceId: 'ws-ent-a' },
        { userId: 'user-a', workspaceId: 'rag-a' }
      )
    );
    mocks.getWorkspaceForMember.mockResolvedValue({
      workspace: { id: 'ws-ent-a', orgId: 'org-a' },
      org: null,
      role: 'viewer',
    });

    const createRes = await widgetPost(
      new Request('http://localhost/api/tools/rag-widgets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ workspaceId: 'rag-a', name: 'Support Bot' }),
      })
    );
    expect(createRes.status).toBe(403);

    const delRes = await widgetDelete(
      new Request('http://localhost/api/tools/rag-widgets?id=w-1', { method: 'DELETE' })
    );
    expect(delRes.status).toBe(403);
    expect(mocks.deleteRagWidgetCascade).not.toHaveBeenCalled();
  });

  it('allows enterprise editor (user-b) to delete linked widget created by user-a', async () => {
    mocks.getAdminDb.mockReturnValue(
      makeDb(
        { userId: 'user-a', enterpriseWorkspaceId: 'ws-ent-a' },
        { userId: 'user-a', workspaceId: 'rag-a' }
      )
    );
    mocks.getWorkspaceForMember.mockResolvedValue({
      workspace: { id: 'ws-ent-a', orgId: 'org-a' },
      org: null,
      role: 'editor',
    });
    mocks.deleteRagWidgetCascade.mockResolvedValue(true);

    const delRes = await widgetDelete(
      new Request('http://localhost/api/tools/rag-widgets?id=w-1', { method: 'DELETE' })
    );
    expect(delRes.status).toBe(200);
    expect(mocks.deleteRagWidgetCascade).toHaveBeenCalledWith('user-b', 'w-1', false, true);
  });
});
