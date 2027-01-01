import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { WORKSPACE_NAV_GROUPS } from '@/data/workspaceNavData';
import {
  buildConversationMarkdown,
  buildMemoryContextSystemPrompt,
  sanitizeExportFilename,
} from '@/components/features/workspace/UnifiedChatView';
import type { AgentMemoryRecord } from '@/lib/v4/foundation';

describe('V4.0 Phase 6 — Premium UX & Unified Chat', () => {
  it('links every static /workspace/* page in WorkspaceShell sidebar navigation and keeps groups focused', () => {
    const items = WORKSPACE_NAV_GROUPS.flatMap((group) => group.items);
    const navHrefs = new Set(items.map((item) => item.href));

    // Ensure every group stays scannable and every nav item ID is unique
    expect(new Set(items.map((item) => item.id)).size).toBe(items.length);
    for (const group of WORKSPACE_NAV_GROUPS) {
      expect(group.items.length).toBeLessThanOrEqual(8);
    }

    // Automatically verify no static src/app/workspace/**/page.tsx route is orphaned from the sidebar
    const workspaceRoot = path.join(process.cwd(), 'src/app/workspace');
    const discoveredRoutes: string[] = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (entry.isDirectory()) {
          if (entry.name.startsWith('[')) continue;
          walk(path.join(dir, entry.name));
        } else if (entry.name === 'page.tsx') {
          const rel = path.relative(workspaceRoot, dir).split(path.sep).filter(Boolean).join('/');
          discoveredRoutes.push(rel ? `/workspace/${rel}` : '/workspace');
        }
      }
    };
    walk(workspaceRoot);

    for (const route of discoveredRoutes) {
      expect(navHrefs.has(route), `Missing sidebar link for ${route}`).toBe(true);
    }

    const chatItem = items.find((item) => item.href === '/workspace/chat');
    expect(chatItem).toBeDefined();
    expect(chatItem?.label).toBe('AI Chat');
    expect(chatItem?.id).toBe('ai-chat');
  });

  it('registers the /workspace/chat route page without nested <main> landmarks', () => {
    const pagePath = path.join(process.cwd(), 'src/app/workspace/chat/page.tsx');
    const viewPath = path.join(
      process.cwd(),
      'src/components/features/workspace/UnifiedChatView.tsx'
    );

    expect(fs.existsSync(pagePath)).toBe(true);
    expect(fs.existsSync(viewPath)).toBe(true);

    const pageSource = fs.readFileSync(pagePath, 'utf8');
    const viewSource = fs.readFileSync(viewPath, 'utf8');

    expect(pageSource).toContain("pathname: '/workspace/chat'");
    expect(pageSource).toContain('WorkspaceShell');
    expect(pageSource).not.toMatch(/<main[\s>]/);
    expect(viewSource).not.toMatch(/<main[\s>]/);
  });

  it('formats conversation Markdown exports cleanly with metadata and turns', () => {
    const md = buildConversationMarkdown({
      title: 'Q1 Launch Strategy',
      mode: 'brain',
      workspaceName: 'Growth Team',
      projectName: 'Bengaluru GTM',
      exportedAt: '2026-12-28T18:00:00.000Z',
      messages: [
        {
          id: 'm1',
          role: 'user',
          content: 'Draft an executive launch checklist.',
          createdAt: '2026-12-28T18:00:01.000Z',
        },
        {
          id: 'm2',
          role: 'assistant',
          content: '1. Finalize landing page\n2. Run free-tier smoke tests',
          modelId: 'llama-3.3-70b',
          tokensUsed: 42,
          createdAt: '2026-12-28T18:00:02.000Z',
        },
      ],
    });

    expect(md).toContain('# Q1 Launch Strategy');
    expect(md).toContain('- **Mode:** Astras Brain');
    expect(md).toContain('- **Workspace:** Growth Team');
    expect(md).toContain('- **Project:** Bengaluru GTM');
    expect(md).toContain('### User');
    expect(md).toContain('### Assistant (llama-3.3-70b · 42 tokens)');
    expect(md).toContain('1. Finalize landing page');
  });

  it('handles empty Markdown exports, filenames, and consented memory prompts', () => {
    const emptyMd = buildConversationMarkdown({
      title: '',
      mode: 'chat',
      messages: [],
      exportedAt: '2026-12-28T18:00:00.000Z',
    });
    expect(emptyMd).toContain('# Astras AI Conversation');
    expect(emptyMd).toContain('_No messages in this conversation._');

    expect(sanitizeExportFilename('Q1 Launch / SEO Audit!')).toBe('q1-launch-seo-audit.md');
    expect(sanitizeExportFilename('   ')).toBe('astras-conversation.md');

    expect(buildMemoryContextSystemPrompt([])).toBeUndefined();
    const memories: AgentMemoryRecord[] = [
      {
        id: 'mem-1',
        scope: 'workspace',
        ownerUid: 'u-1',
        workspaceId: 'ws-1',
        fact: 'Prefer concise bullet points with INR pricing.',
        consentedAt: '2026-12-28T00:00:00.000Z',
        createdAt: '2026-12-28T00:00:00.000Z',
        updatedAt: '2026-12-28T00:00:00.000Z',
      },
    ];
    const prompt = buildMemoryContextSystemPrompt(memories);
    expect(prompt).toContain('1. Prefer concise bullet points with INR pricing.');
  });

  it('defines .dark WCAG AA contrast overrides in globals.css', () => {
    const cssPath = path.join(process.cwd(), 'src/styles/globals.css');
    const css = fs.readFileSync(cssPath, 'utf8');

    expect(css).toContain('.dark');
    expect(css).toContain('.dark .bg-\\[\\#F7FAFB\\]');
    expect(css).toContain('.dark .bg-\\[\\#EDF4F6\\]');
    expect(css).toContain('.dark .text-\\[\\#07212B\\]');
  });
});
