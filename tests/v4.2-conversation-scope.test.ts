import { beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({
  collection: vi.fn(),
  getAll: vi.fn(),
}));

vi.mock('@/lib/firebase/admin', () => ({ getAdminDb: () => db }));

import { canUseProjectLink, listAgentMemories, listConversations } from '@/lib/v4/store';

function snapshot(id: string, data: Record<string, unknown>) {
  return { id, exists: true, data: () => data };
}

function project(id: string, visibility: 'private' | 'workspace', workspaceId = 'workspace-a') {
  return { id, visibility, workspaceId, createdBy: 'owner' };
}

function conversation(id: string, workspaceId?: string, projectId?: string) {
  return snapshot(id, { id, workspaceId, projectId, updatedAt: '2026-01-01T00:00:00.000Z' });
}

describe('conversation scope', () => {
  beforeEach(() => vi.resetAllMocks());

  it('accepts project links only in the authorized workspace and honors private ownership', async () => {
    const read = vi
      .fn()
      .mockResolvedValue(snapshot('private-id', project('private-id', 'private')));
    db.collection.mockReturnValue({ doc: () => ({ get: read }) });
    const request = { projectId: 'private-id', workspaceId: 'workspace-a', userId: 'viewer' };

    await expect(canUseProjectLink(request)).resolves.toBe(false);
    await expect(canUseProjectLink({ ...request, userId: 'owner' })).resolves.toBe(true);
    await expect(
      canUseProjectLink({ ...request, userId: 'owner', workspaceId: 'workspace-b' })
    ).resolves.toBe(false);
    await expect(canUseProjectLink({ ...request, workspaceId: undefined })).resolves.toBe(false);
  });

  it('keeps personal history separate from workspace threads authored by the same user', async () => {
    db.collection.mockReturnValue({
      where: () => ({
        limit: () => ({
          get: async () => ({
            docs: [conversation('personal'), conversation('team', 'workspace-a')],
          }),
        }),
      }),
    });

    await expect(listConversations({ userId: 'owner' })).resolves.toEqual([
      expect.objectContaining({ id: 'personal' }),
    ]);
    expect(db.getAll).not.toHaveBeenCalled();
  });

  it('filters inaccessible project threads from the workspace-wide list', async () => {
    db.collection.mockReturnValue({
      doc: (id: string) => id,
      where: () => ({
        limit: () => ({
          get: async () => ({
            docs: [
              conversation('direct', 'workspace-a'),
              conversation('private', 'workspace-a', 'private-id'),
              conversation('public', 'workspace-a', 'public-id'),
              conversation('foreign', 'workspace-a', 'foreign-id'),
              conversation('deleted', 'workspace-a', 'deleted-id'),
            ],
          }),
        }),
      }),
    });
    db.getAll.mockResolvedValue([
      snapshot('private-id', project('private-id', 'private')),
      snapshot('public-id', project('public-id', 'workspace')),
      snapshot('foreign-id', project('foreign-id', 'workspace', 'workspace-b')),
      { id: 'deleted-id', exists: false },
    ]);

    const visible = await listConversations({ userId: 'viewer', workspaceId: 'workspace-a' });
    expect(visible.map(({ id }) => id)).toEqual(['direct', 'public']);
    expect(db.getAll).toHaveBeenCalledTimes(1);
  });
  it('excludes unrelated project, agent, and private memories from general workspace chat', async () => {
    const base = { workspaceId: 'workspace-a', ownerUid: 'owner', updatedAt: '2026-01-01' };
    db.collection.mockReturnValue({
      where: () => ({
        limit: () => ({
          get: async () => ({
            docs: [
              snapshot('shared', { ...base, id: 'shared', scope: 'workspace' }),
              snapshot('private', { ...base, id: 'private', scope: 'user' }),
              snapshot('project', {
                ...base,
                id: 'project',
                scope: 'project',
                projectId: 'project-a',
              }),
              snapshot('agent', { ...base, id: 'agent', scope: 'agent', agentId: 'agent-a' }),
            ],
          }),
        }),
      }),
    });
    const visible = await listAgentMemories({
      ownerUid: 'other-member',
      workspaceId: 'workspace-a',
    });
    expect(visible.map(({ id }) => id)).toEqual(['shared']);
    expect(db.getAll).not.toHaveBeenCalled();
  });
});
