import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  requireActiveUser: vi.fn(),
  getSystemSettings: vi.fn(),
  isSkillEnabled: vi.fn(),
  checkRateLimit: vi.fn(),
  reserveProviderCall: vi.fn(),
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
  reserveProviderCall: mocks.reserveProviderCall,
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

import { canUsePublicRagWorkspace } from '@/lib/agent/rag/firestoreVectorStore';
import { POST as embedPost } from '@/app/api/tools/rag-embed/route';
import { POST as searchPost } from '@/app/api/tools/rag-search/route';
import { DELETE as widgetDelete, POST as widgetPost } from '@/app/api/tools/rag-widgets/route';

function makeDb(
  wsData: Record<string, unknown> | null,
  widgetData: Record<string, unknown> | null = null,
  enterpriseData: Record<string, unknown> | null = null
) {
  return {
    collection: (name: string) => ({
      doc: () => ({
        get: async () => {
          if (name === 'rag_workspaces') {
            return { exists: wsData !== null, data: () => wsData };
          }
          if (name === 'workspaces') {
            return { exists: enterpriseData !== null, data: () => enterpriseData };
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
    mocks.reserveProviderCall.mockResolvedValue({ ok: true });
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

  function searchRequest() {
    return new Request('http://localhost/api/tools/rag-search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ workspaceId: 'rag-a', query: 'pricing' }),
    });
  }

  it('requires current enterprise membership for the original KB owner', async () => {
    mocks.getAdminDb.mockReturnValue(
      makeDb({ userId: 'user-b', enterpriseWorkspaceId: 'ws-ent-a' })
    );
    mocks.getWorkspaceForMember.mockResolvedValue(null);

    expect((await searchPost(searchRequest())).status).toBe(404);
    expect(mocks.checkRateLimit).not.toHaveBeenCalled();
    expect(mocks.reserveProviderCall).not.toHaveBeenCalled();
  });

  it('fails closed if the user quota store is unavailable', async () => {
    mocks.getAdminDb.mockReturnValue(makeDb({ userId: 'user-b' }));
    mocks.checkRateLimit.mockResolvedValue({ ok: false, unavailable: true });

    expect((await searchPost(searchRequest())).status).toBe(503);
    expect(mocks.checkRateLimit).toHaveBeenCalledWith(
      expect.any(String),
      'user-b',
      25,
      86_400,
      expect.any(AbortSignal),
      { failClosed: true }
    );
    expect(mocks.reserveProviderCall).not.toHaveBeenCalled();
  });

  it('passes the linked workspace confidentiality requirement to the provider policy', async () => {
    vi.stubEnv('GEMINI_API_KEY', 'fixture-only');
    mocks.getAdminDb.mockReturnValue(
      makeDb({ userId: 'user-b', enterpriseWorkspaceId: 'ws-ent-a' })
    );
    mocks.getWorkspaceForMember.mockResolvedValue({
      workspace: { quota: { confidentialOnly: true } },
      role: 'viewer',
    });
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('unexpected call'));
    mocks.reserveProviderCall.mockResolvedValue({ ok: false, reason: 'confidential_blocked' });
    try {
      expect((await searchPost(searchRequest())).status).toBe(503);
      expect(mocks.reserveProviderCall).toHaveBeenCalledWith('gemini', expect.any(AbortSignal), 1, {
        model: 'gemini-embedding-001',
        isConfidential: true,
      });
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally {
      fetchSpy.mockRestore();
      vi.unstubAllEnvs();
    }
  });

  it('fails closed for a consented embedding batch when its quota store is unavailable', async () => {
    vi.stubEnv('GEMINI_API_KEY', 'fixture-only');
    mocks.checkRateLimit.mockResolvedValue({ ok: false, unavailable: true });
    try {
      const res = await embedPost(
        new Request('http://localhost/api/tools/rag-embed', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ texts: ['first', 'second'], consent: true }),
        })
      );
      expect(res.status).toBe(503);
      expect(mocks.checkRateLimit).toHaveBeenCalledWith(
        expect.any(String),
        'user-b',
        240,
        86_400,
        expect.any(AbortSignal),
        { units: 2, failClosed: true }
      );
      expect(mocks.reserveProviderCall).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('allows public channel retrieval only for an existing, non-confidential knowledge base', async () => {
    const personal = { userId: 'user-a' };
    const linked = { ...personal, enterpriseWorkspaceId: 'ws-ent-a' };
    mocks.getAdminDb.mockReturnValue(makeDb(personal));
    await expect(canUsePublicRagWorkspace('rag-a')).resolves.toBe(true);
    mocks.getAdminDb.mockReturnValue(makeDb(linked, null, { quota: { confidentialOnly: false } }));
    await expect(canUsePublicRagWorkspace('rag-a')).resolves.toBe(true);
    mocks.getAdminDb.mockReturnValue(makeDb(linked, null, { quota: { confidentialOnly: true } }));
    await expect(canUsePublicRagWorkspace('rag-a')).resolves.toBe(false);
    mocks.getAdminDb.mockReturnValue(makeDb(linked));
    await expect(canUsePublicRagWorkspace('rag-a')).resolves.toBe(false);
    mocks.getAdminDb.mockReturnValue(makeDb(null));
    await expect(canUsePublicRagWorkspace('rag-a')).resolves.toBe(false);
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
