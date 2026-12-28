import { describe, expect, it } from 'vitest';
import { filterConversationsByQuery } from '@/components/features/workspace/UnifiedChatView';
import type { ConversationRecord, ProjectRecord } from '@/lib/v4/foundation';
import {
  ProjectExportAccessError,
  buildProjectExportBundle,
  canAccessProjectResource,
} from '@/lib/v4/projectExport';

function makeProject(overrides: Partial<ProjectRecord> = {}): ProjectRecord {
  return {
    id: 'proj-1',
    orgId: 'org-secret-1',
    workspaceId: 'ws-alpha',
    name: 'Q2 GTM Plan',
    description: 'Launch roadmap for Bengaluru enterprise teams',
    visibility: 'workspace',
    createdBy: 'uid-owner',
    createdAt: '2026-12-28T10:00:00.000Z',
    updatedAt: '2026-12-28T12:00:00.000Z',
    ...overrides,
  };
}

function makeConversation(overrides: Partial<ConversationRecord> = {}): ConversationRecord {
  return {
    id: 'conv-1',
    userId: 'uid-owner',
    workspaceId: 'ws-alpha',
    orgId: 'org-secret-1',
    projectId: 'proj-1',
    title: 'Pricing Review Thread',
    messageCount: 6,
    createdAt: '2026-12-28T10:05:00.000Z',
    updatedAt: '2026-12-28T11:00:00.000Z',
    ...overrides,
  };
}

describe('V4.1 Sprint 6 — Workspace Chat UX & Project Export Isolation', () => {
  it('denies cross-workspace access in canAccessProjectResource even when ownerUid matches', () => {
    expect(
      canAccessProjectResource({
        projectWorkspaceId: 'ws-alpha',
        userWorkspaceIds: ['ws-beta'],
        ownerUid: 'uid-owner',
        actorUid: 'uid-owner',
      })
    ).toBe(false);

    expect(
      canAccessProjectResource({
        projectWorkspaceId: 'ws-alpha',
        userWorkspaceIds: [],
        ownerUid: 'uid-owner',
        actorUid: 'uid-intruder',
      })
    ).toBe(false);

    expect(
      canAccessProjectResource({
        projectWorkspaceId: 'ws-alpha',
        userWorkspaceIds: ['ws-alpha', 'ws-beta'],
        ownerUid: 'uid-owner',
        actorUid: 'uid-teammate',
      })
    ).toBe(true);

    expect(
      canAccessProjectResource({
        projectWorkspaceId: 'ws-alpha',
        userWorkspaceIds: ['ws-alpha'],
        ownerUid: 'uid-owner',
        actorUid: 'uid-teammate',
        visibility: 'private',
      })
    ).toBe(false);

    expect(
      canAccessProjectResource({
        projectWorkspaceId: undefined,
        userWorkspaceIds: [],
        ownerUid: 'uid-owner',
        actorUid: 'uid-other',
      })
    ).toBe(false);

    expect(
      canAccessProjectResource({
        projectWorkspaceId: undefined,
        userWorkspaceIds: [],
        ownerUid: 'uid-owner',
        actorUid: 'uid-owner',
      })
    ).toBe(true);
  });

  it('builds a clean project export bundle, verifies ownership, and strips internal tokens', () => {
    const dirtyProject = makeProject({
      description:
        'Use Bearer abcdef1234567890xyz and internal_token=tok_secret_9876543210ab or sk-1234567890abcdef1234567890',
    }) as ProjectRecord & { internalToken?: string };
    dirtyProject.internalToken = 'secret-internal-token-value';

    const convMatch = makeConversation({
      id: 'conv-match',
      title: 'Audit with eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTYifQ.signature123456',
      messageCount: 4,
    }) as ConversationRecord & { accessToken?: string };
    convMatch.accessToken = 'should-not-leak';

    const convOtherWorkspace = makeConversation({
      id: 'conv-cross-ws',
      workspaceId: 'ws-beta',
      projectId: 'proj-1',
      title: 'Leaked Cross-Workspace Thread',
      messageCount: 10,
    });

    const convOtherProject = makeConversation({
      id: 'conv-other-proj',
      workspaceId: 'ws-alpha',
      projectId: 'proj-999',
      title: 'Other Project Thread',
      messageCount: 8,
    });

    expect(() =>
      buildProjectExportBundle({
        project: dirtyProject,
        conversations: [convMatch],
        memoryCount: 3,
        actorUid: 'uid-intruder',
        userWorkspaceIds: ['ws-beta'],
      })
    ).toThrow(ProjectExportAccessError);

    const bundle = buildProjectExportBundle({
      project: dirtyProject,
      conversations: [convMatch, convOtherWorkspace, convOtherProject],
      memoryCount: 5,
      actorUid: 'uid-owner',
      userWorkspaceIds: ['ws-alpha'],
      exportedAt: '2026-12-28T19:00:00.000Z',
    });

    expect(bundle.version).toBe('v4.1');
    expect(bundle.exportedAt).toBe('2026-12-28T19:00:00.000Z');
    expect(bundle.project).toEqual({
      id: 'proj-1',
      workspaceId: 'ws-alpha',
      name: 'Q2 GTM Plan',
      description: expect.not.stringContaining('abcdef1234567890xyz'),
      visibility: 'workspace',
      createdAt: '2026-12-28T10:00:00.000Z',
      updatedAt: '2026-12-28T12:00:00.000Z',
    });
    expect(bundle.conversations).toHaveLength(1);
    expect(bundle.conversations[0]?.id).toBe('conv-match');
    expect(bundle.stats).toEqual({
      conversationCount: 1,
      totalMessages: 4,
      memoryCount: 5,
    });

    const serialized = JSON.stringify(bundle);
    expect(serialized).not.toContain('org-secret-1');
    expect(serialized).not.toContain('uid-owner');
    expect(serialized).not.toContain('secret-internal-token-value');
    expect(serialized).not.toContain('should-not-leak');
    expect(serialized).not.toContain('sk-1234567890abcdef1234567890');
    expect(serialized).not.toContain('eyJhbGciOiJIUzI1NiJ9');
    expect(serialized).not.toContain('tok_secret_9876543210ab');
    expect(serialized).not.toContain('Leaked Cross-Workspace Thread');
    expect(serialized).not.toContain('Other Project Thread');
  });

  it('filters conversations by case-insensitive search query and excludes archived IDs', () => {
    const list: ConversationRecord[] = [
      makeConversation({ id: 'c1', title: 'SEO Audit for Bengaluru' }),
      makeConversation({ id: 'c2', title: 'Q1 Launch Strategy' }),
      makeConversation({ id: 'c3', title: 'Billing & GST Review' }),
    ];

    expect(filterConversationsByQuery(list, '')).toHaveLength(3);
    expect(filterConversationsByQuery(list, '   ')).toHaveLength(3);

    const seoMatches = filterConversationsByQuery(list, '  seo ');
    expect(seoMatches.map((c) => c.id)).toEqual(['c1']);

    const activeMatches = filterConversationsByQuery(list, '', ['c2']);
    expect(activeMatches.map((c) => c.id)).toEqual(['c1', 'c3']);

    expect(filterConversationsByQuery(list, 'nonexistent')).toEqual([]);
  });
});
