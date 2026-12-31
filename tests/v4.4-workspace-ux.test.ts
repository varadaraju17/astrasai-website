import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { sortPinnedConversations } from '@/components/features/workspace/UnifiedChatView';
import { WORKSPACE_GOALS, WORKSPACE_QUICK_LINKS } from '@/data/workspaceGoalsData';
import type { ConversationRecord } from '@/lib/v4/foundation';

describe('V4.4 Workspace UX, Onboarding & Home Dashboard', () => {
  it('defines 6 unique zero-cost onboarding goals pointing to real internal routes', () => {
    expect(WORKSPACE_GOALS).toHaveLength(6);
    const ids = new Set(WORKSPACE_GOALS.map((g) => g.id));
    expect(ids.size).toBe(6);

    for (const goal of WORKSPACE_GOALS) {
      expect(goal.zeroCost).toBe(true);
      expect(goal.href.startsWith('/')).toBe(true);
      expect(goal.firstTask.length).toBeGreaterThan(15);
      const pagePath = path.join(process.cwd(), 'src/app', goal.href, 'page.tsx');
      expect(fs.existsSync(pagePath)).toBe(true);
    }
  });

  it('defines quick links pointing to real internal routes', () => {
    expect(WORKSPACE_QUICK_LINKS.length).toBeGreaterThanOrEqual(4);
    for (const item of WORKSPACE_QUICK_LINKS) {
      const pagePath = path.join(process.cwd(), 'src/app', item.href, 'page.tsx');
      expect(fs.existsSync(pagePath)).toBe(true);
    }
  });

  it('keeps WorkspaceHomeDashboard accessible (no nested <main>) and auth-gates network fetches', () => {
    const filePath = path.join(
      process.cwd(),
      'src/components/features/workspace/WorkspaceHomeDashboard.tsx'
    );
    const src = fs.readFileSync(filePath, 'utf8');
    expect(src).not.toMatch(/<main[\s>]/);
    expect(src).toContain('if (authLoading || !profile) return;');
    expect(src).toContain('aria-labelledby="onboarding-goal-heading"');
  });

  it('sorts pinned conversations ahead of unpinned ones while preserving relative order', () => {
    const sample: ConversationRecord[] = [
      { id: 'c1', userId: 'u1', title: 'First', messageCount: 2, createdAt: '1', updatedAt: '1' },
      { id: 'c2', userId: 'u1', title: 'Second', messageCount: 2, createdAt: '2', updatedAt: '2' },
      { id: 'c3', userId: 'u1', title: 'Third', messageCount: 2, createdAt: '3', updatedAt: '3' },
      { id: 'c4', userId: 'u1', title: 'Fourth', messageCount: 2, createdAt: '4', updatedAt: '4' },
    ];
    expect(sortPinnedConversations(sample, []).map((c) => c.id)).toEqual(['c1', 'c2', 'c3', 'c4']);
    expect(sortPinnedConversations(sample, ['c3', 'c2']).map((c) => c.id)).toEqual([
      'c2',
      'c3',
      'c1',
      'c4',
    ]);
  });

  it('wires pinning, in-thread search, and inline edit-and-resend in Unified Chat', () => {
    const viewSrc = fs.readFileSync(
      path.join(process.cwd(), 'src/components/features/workspace/UnifiedChatView.tsx'),
      'utf8'
    );
    const listSrc = fs.readFileSync(
      path.join(process.cwd(), 'src/components/features/intelligence/ChatMessageList.tsx'),
      'utf8'
    );
    expect(viewSrc).toContain('handleTogglePin');
    expect(viewSrc).toContain('handleEditAndResend');
    expect(viewSrc).toContain('aria-pressed={isPinned}');
    expect(viewSrc).toContain('Search messages in this thread');
    expect(listSrc).toContain('Edit message before resending');
    expect(listSrc).toContain('Save &amp; resend');
  });
});
