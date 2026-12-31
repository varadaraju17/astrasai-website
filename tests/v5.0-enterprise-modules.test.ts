import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { ConversationRecord, ProjectRecord } from '@/lib/v4/foundation';
import type { WorkflowRunRecord } from '@/lib/v4/workflowStore';
import {
  filterActivityRuns,
  summarizeActivityRuns,
  toActivityRunItem,
} from '@/lib/v5/runsActivity';
import {
  filterProjectConversations,
  PROJECT_WORKSPACE_TABS,
  sortProjectsByUpdated,
  summarizeProjectResources,
} from '@/lib/v5/projectWorkspace';
import {
  buildFaqMarkdownExport,
  extractFaqSuggestionsFromLeads,
  summarizeSupportMetrics,
} from '@/lib/v5/supportIntelligence';

describe('V5.0 Enterprise Modules (Activity Center, Connected Projects, Astras Support)', () => {
  it('registers all V5.0 route pages and keeps components free of nested <main> landmarks', () => {
    const routes = [
      'src/app/workspace/runs/page.tsx',
      'src/app/workspace/projects/page.tsx',
      'src/app/workspace/projects/[id]/page.tsx',
      'src/app/workspace/support/page.tsx',
    ];
    for (const rel of routes) {
      const full = path.join(process.cwd(), rel);
      expect(fs.existsSync(full)).toBe(true);
      const src = fs.readFileSync(full, 'utf8');
      expect(src).not.toMatch(/<main[\s>]/);
      expect(src).toContain('WorkspaceShell');
    }

    const views = [
      'src/components/features/runs/AgentActivityCenterView.tsx',
      'src/components/features/projects/ProjectsHubView.tsx',
      'src/components/features/projects/ProjectDetailView.tsx',
      'src/components/features/support/SupportIntelligenceView.tsx',
    ];
    for (const rel of views) {
      const src = fs.readFileSync(path.join(process.cwd(), rel), 'utf8');
      expect(src).not.toMatch(/<main[\s>]/);
      expect(src).toContain('if (authLoading || !profile) return;');
    }
  });

  it('normalizes, filters, and summarizes Activity Center runs with ₹0 cost policy', () => {
    const makeRun = (
      id: string,
      status: WorkflowRunRecord['status'],
      tokens: number
    ): WorkflowRunRecord => ({
      id,
      workflowId: 'wf-seo',
      workspaceId: 'ws-1',
      ownerUid: 'u-1',
      status,
      completedNodeIds: ['n1', 'n2'],
      currentStep: 2,
      checkpointState: { workflowName: 'SEO Audit', provider: 'groq', totalTokensUsed: tokens },
      createdAt: '2026-12-30T00:00:00.000Z',
      updatedAt: '2026-12-30T00:05:00.000Z',
    });

    const items = [
      toActivityRunItem(makeRun('r1', 'awaiting_approval', 120)),
      toActivityRunItem(makeRun('r2', 'completed', 80)),
      toActivityRunItem(makeRun('r3', 'failed', 0)),
    ];

    expect(items[0].actions.canApprove).toBe(true);
    expect(items[0].actions.canCancel).toBe(true);
    expect(items[0].actions.canResume).toBe(true);
    expect(items[2].actions.canRetry).toBe(true);
    expect(items[0].estimatedCostUsd).toBe(0);

    expect(filterActivityRuns(items, 'awaiting_approval', '')).toHaveLength(1);
    expect(filterActivityRuns(items, 'all', 'groq')).toHaveLength(3);

    const summary = summarizeActivityRuns(items);
    expect(summary.total).toBe(3);
    expect(summary.awaitingApproval).toBe(1);
    expect(summary.completed).toBe(1);
    expect(summary.failed).toBe(1);
    expect(summary.recordedTokens).toBe(200);
  });

  it('filters connected project conversations and sorts projects cleanly', () => {
    expect(PROJECT_WORKSPACE_TABS.length).toBe(6);

    const conversations: ConversationRecord[] = [
      {
        id: 'c1',
        userId: 'u1',
        projectId: 'p1',
        title: 'Launch brief',
        messageCount: 4,
        createdAt: '2026-12-30T00:00:00.000Z',
        updatedAt: '2026-12-30T01:00:00.000Z',
      },
      {
        id: 'c2',
        userId: 'u1',
        projectId: 'p2',
        title: 'Other project',
        messageCount: 2,
        createdAt: '2026-12-30T00:00:00.000Z',
        updatedAt: '2026-12-30T01:00:00.000Z',
      },
    ];

    expect(filterProjectConversations(conversations, 'p1')).toHaveLength(1);
    expect(
      summarizeProjectResources({
        conversations,
        projectId: 'p1',
        memoriesCount: 3,
        agentsCount: 2,
        workflowsCount: 1,
      })
    ).toEqual({
      conversations: 1,
      knowledgeMemories: 3,
      agents: 2,
      workflows: 1,
    });

    const projects: ProjectRecord[] = [
      {
        id: 'p-old',
        orgId: 'o1',
        workspaceId: 'w1',
        name: 'Older',
        description: '',
        visibility: 'workspace',
        createdBy: 'u1',
        createdAt: '2026-12-01T00:00:00.000Z',
        updatedAt: '2026-12-01T00:00:00.000Z',
      },
      {
        id: 'p-new',
        orgId: 'o1',
        workspaceId: 'w1',
        name: 'Newer',
        description: '',
        visibility: 'private',
        createdBy: 'u1',
        createdAt: '2026-12-20T00:00:00.000Z',
        updatedAt: '2026-12-25T00:00:00.000Z',
      },
    ];
    expect(sortProjectsByUpdated(projects).map((p) => p.id)).toEqual(['p-new', 'p-old']);
  });

  it('clusters real support leads into deterministic FAQ gap drafts with zero LLM calls', () => {
    const widgets = [
      { id: 'w1', name: 'Main Site Bot', active: true },
      { id: 'w2', name: 'Legacy Bot', active: false },
    ];
    const leads = [
      { id: 'l1', summary: 'Refund policy international orders' },
      { id: 'l2', summary: 'Refund policy for international orders?' },
      { id: 'l3', summary: 'WhatsApp integration setup pricing' },
      { id: 'l4', summary: 'Requested human follow-up' },
    ];

    const metrics = summarizeSupportMetrics(widgets, leads);
    expect(metrics.totalWidgets).toBe(2);
    expect(metrics.activeWidgets).toBe(1);
    expect(metrics.totalLeadsAndFollowUps).toBe(4);
    expect(metrics.faqGapCount).toBe(2);

    const suggestions = extractFaqSuggestionsFromLeads(leads);
    expect(suggestions[0].occurrences).toBe(2);

    const md = buildFaqMarkdownExport(suggestions);
    expect(md).toContain('# Astras Support FAQ Draft');
    expect(md).toContain('mentions: 2');
  });

  it('preserves agent kind/originalStatus in Activity Center and clusters unanswered widget chats', () => {
    const agentRun = toActivityRunItem({
      id: 'ag-1',
      workflowId: 'agent-seo-assistant',
      workspaceId: 'ws-1',
      ownerUid: 'u-1',
      status: 'failed',
      completedNodeIds: ['supervisor-1', 'llm_worker-2'],
      currentStep: 2,
      checkpointState: {
        kind: 'agent',
        agentName: 'SEO Assistant',
        originalStatus: 'max_steps_reached',
        provider: 'groq',
        totalTokensUsed: 410,
      },
      createdAt: '2026-12-30T00:00:00.000Z',
      updatedAt: '2026-12-30T00:01:00.000Z',
    });

    expect(agentRun.kind).toBe('agent');
    expect(agentRun.statusLabel).toBe('max steps reached');

    const unanswered = [
      { id: 'u1', question: 'GST invoice billing details?' },
      { id: 'u2', question: 'GST invoice billing details please' },
    ];
    const metrics = summarizeSupportMetrics([], [], unanswered);
    expect(metrics.totalUnansweredChats).toBe(2);
    expect(metrics.faqGapCount).toBe(1);
  });

  it('evaluates human-reviewed quality cases (claims, sources, abstention, overlap) with 0 tokens', async () => {
    const { runQualityEvaluationSuite } = await import('@/lib/v5/evalQuality');
    const summary = runQualityEvaluationSuite(
      [
        {
          id: 'q1',
          question: 'What is the setup timeline?',
          expectedAnswer: 'Standard setup takes 5 business days with email onboarding.',
          requiredClaims: ['5 business days'],
          forbiddenClaims: ['free forever'],
          expectedSourceIds: ['src-1'],
          shouldAbstain: false,
        },
        {
          id: 'q2',
          question: 'Do you sell quantum servers?',
          requiredClaims: [],
          forbiddenClaims: ['yes, we sell'],
          expectedSourceIds: [],
          shouldAbstain: true,
        },
      ],
      {
        q1: {
          answer: 'Standard setup takes 5 business days with guided onboarding.',
          citedSourceIds: ['src-1'],
        },
        q2: {
          answer: 'I cannot verify that from the available documents. Please leave your contact.',
        },
      }
    );

    expect(summary.total).toBe(2);
    expect(summary.passed).toBe(2);
    expect(summary.passRate).toBe(1);
    expect(summary.abstentionAccuracy).toBe(1);
    expect(summary.forbiddenViolations).toBe(0);
  });
});
