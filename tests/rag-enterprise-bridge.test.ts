import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  requireActiveUser: vi.fn(),
  getSystemSettings: vi.fn(),
  isSkillEnabled: vi.fn(),
  checkRateLimit: vi.fn(),
  getWorkspaceForMember: vi.fn(),
  appendWorkspaceAuditLog: vi.fn(),
  getRagWorkspaceById: vi.fn(),
  listUserRagWorkspaces: vi.fn(),
  upsertRagWorkspace: vi.fn(),
  deleteRagWorkspace: vi.fn(),
}));

vi.mock('@/lib/auth/authorize', () => ({ requireActiveUser: mocks.requireActiveUser }));
vi.mock('@/lib/system/settings', () => ({
  getSystemSettings: mocks.getSystemSettings,
  isSkillEnabled: mocks.isSkillEnabled,
}));
vi.mock('@/lib/security/rateLimit', () => ({ checkRateLimit: mocks.checkRateLimit }));
vi.mock('@/lib/security/http', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/security/http')>();
  return { ...actual, isAllowedOrigin: () => true };
});
vi.mock('@/lib/workspace/store', () => ({ getWorkspaceForMember: mocks.getWorkspaceForMember }));
vi.mock('@/lib/workspace/auditLog', () => ({
  appendWorkspaceAuditLog: mocks.appendWorkspaceAuditLog,
}));
vi.mock('@/lib/agent/rag/firestoreVectorStore', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/agent/rag/firestoreVectorStore')>();
  return {
    ...actual,
    getRagWorkspaceById: mocks.getRagWorkspaceById,
    listUserRagWorkspaces: mocks.listUserRagWorkspaces,
    upsertRagWorkspace: mocks.upsertRagWorkspace,
    deleteRagWorkspace: mocks.deleteRagWorkspace,
  };
});

import { DELETE, GET, POST } from '@/app/api/tools/rag-workspaces/route';

describe('rag_workspaces ↔ enterprise workspaces bridge', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireActiveUser.mockResolvedValue({
      user: { uid: 'u1', email: 'u1@example.com', role: 'user', plan: 'free' },
      response: null,
    });
    mocks.getSystemSettings.mockResolvedValue({});
    mocks.isSkillEnabled.mockReturnValue(true);
    mocks.checkRateLimit.mockResolvedValue({ ok: true, retryAfter: 0 });
    mocks.appendWorkspaceAuditLog.mockResolvedValue(null);
  });

  it('returns 404 for non-member on GET and POST with enterpriseWorkspaceId', async () => {
    mocks.getWorkspaceForMember.mockResolvedValue(null);

    const getRes = await GET(
      new Request('http://localhost/api/tools/rag-workspaces?enterpriseWorkspaceId=ws-ent-1')
    );
    expect(getRes.status).toBe(404);

    const postRes = await POST(
      new Request('http://localhost/api/tools/rag-workspaces', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Team KB', enterpriseWorkspaceId: 'ws-ent-1' }),
      })
    );
    expect(postRes.status).toBe(404);
    expect(mocks.upsertRagWorkspace).not.toHaveBeenCalled();
  });

  it('filters former enterprise memberships out of the default knowledge-base list', async () => {
    mocks.listUserRagWorkspaces.mockResolvedValue([
      { id: 'personal' },
      { id: 'revoked', enterpriseWorkspaceId: 'former-team' },
      { id: 'current', enterpriseWorkspaceId: 'current-team' },
      { id: 'another-current', enterpriseWorkspaceId: 'current-team' },
    ]);
    mocks.getWorkspaceForMember.mockImplementation(async (id) =>
      id === 'current-team' ? { role: 'viewer' } : null
    );

    const response = await GET(new Request('http://localhost/api/tools/rag-workspaces'));
    expect(response.status).toBe(200);
    expect((await response.json()).workspaces.map(({ id }: { id: string }) => id)).toEqual([
      'personal',
      'current',
      'another-current',
    ]);
    expect(mocks.getWorkspaceForMember).toHaveBeenCalledTimes(2);
  });

  it('blocks viewer role from creating, renaming, or deleting linked KB (403)', async () => {
    mocks.getWorkspaceForMember.mockResolvedValue({
      workspace: { id: 'ws-ent-1', orgId: 'org-1' },
      org: null,
      role: 'viewer',
    });
    mocks.getRagWorkspaceById.mockResolvedValue({
      id: 'rag-1',
      userId: 'owner-uid',
      name: 'Shared KB',
      docCount: 1,
      chunkCount: 2,
      enterpriseWorkspaceId: 'ws-ent-1',
      orgId: 'org-1',
    });

    const createRes = await POST(
      new Request('http://localhost/api/tools/rag-workspaces', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Team KB', enterpriseWorkspaceId: 'ws-ent-1' }),
      })
    );
    expect(createRes.status).toBe(403);

    const renameRes = await POST(
      new Request('http://localhost/api/tools/rag-workspaces', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ workspaceId: 'rag-1', name: 'Renamed' }),
      })
    );
    expect(renameRes.status).toBe(403);

    const delRes = await DELETE(
      new Request('http://localhost/api/tools/rag-workspaces?id=rag-1', { method: 'DELETE' })
    );
    expect(delRes.status).toBe(403);
    expect(mocks.deleteRagWorkspace).not.toHaveBeenCalled();
  });

  it('allows editor to create linked KB, derives orgId server-side, and logs audit', async () => {
    mocks.getWorkspaceForMember.mockResolvedValue({
      workspace: { id: 'ws-ent-1', orgId: 'org-derived' },
      org: null,
      role: 'editor',
    });
    mocks.upsertRagWorkspace.mockResolvedValue({
      id: 'rag-new',
      userId: 'u1',
      name: 'Team KB',
      docCount: 0,
      chunkCount: 0,
      enterpriseWorkspaceId: 'ws-ent-1',
      orgId: 'org-derived',
    });

    const res = await POST(
      new Request('http://localhost/api/tools/rag-workspaces', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Team KB', enterpriseWorkspaceId: 'ws-ent-1' }),
      })
    );
    expect(res.status).toBe(200);
    expect(mocks.upsertRagWorkspace).toHaveBeenCalledWith(
      expect.objectContaining({
        enterpriseWorkspaceId: 'ws-ent-1',
        orgId: 'org-derived',
        allowLinkedWorkspaceMember: true,
      })
    );
    expect(mocks.appendWorkspaceAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({
        orgId: 'org-derived',
        workspaceId: 'ws-ent-1',
        action: 'rag.workspace.created',
        target: 'rag-new',
      })
    );
  });

  it('blocks re-linking an existing KB to a different enterprise workspace (403)', async () => {
    mocks.getRagWorkspaceById.mockResolvedValue({
      id: 'rag-1',
      userId: 'u1',
      name: 'Shared KB',
      docCount: 1,
      chunkCount: 2,
      enterpriseWorkspaceId: 'ws-ent-1',
      orgId: 'org-1',
    });

    const res = await POST(
      new Request('http://localhost/api/tools/rag-workspaces', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          workspaceId: 'rag-1',
          name: 'Hijack',
          enterpriseWorkspaceId: 'ws-ent-2',
        }),
      })
    );
    expect(res.status).toBe(403);
    expect(mocks.upsertRagWorkspace).not.toHaveBeenCalled();
  });
});
