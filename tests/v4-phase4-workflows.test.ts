import { afterEach, describe, expect, it } from 'vitest';
import { getRegisteredTool } from '@/lib/agent/tools/registry';
import {
  WORKFLOW_TEMPLATES,
  isQstashConfigured,
  planParallelWorkflowBatches,
  workflowDefInputSchema,
  workflowDefRecordSchema,
  workflowRunPatchSchema,
  workflowRunRecordSchema,
} from '@/lib/v4/workflowStore';
import { workflowDefinitionSchema, type WorkflowDefinition } from '@/lib/workflows/types';
import { validateWorkflowGraph } from '@/lib/workflows/validator';

const ORIGINAL_QSTASH_TOKEN = process.env.QSTASH_TOKEN;
const ORIGINAL_QSTASH_SIGNING_KEY = process.env.QSTASH_CURRENT_SIGNING_KEY;

function restoreQstashEnv() {
  if (ORIGINAL_QSTASH_TOKEN === undefined) {
    delete process.env.QSTASH_TOKEN;
  } else {
    process.env.QSTASH_TOKEN = ORIGINAL_QSTASH_TOKEN;
  }
  if (ORIGINAL_QSTASH_SIGNING_KEY === undefined) {
    delete process.env.QSTASH_CURRENT_SIGNING_KEY;
  } else {
    process.env.QSTASH_CURRENT_SIGNING_KEY = ORIGINAL_QSTASH_SIGNING_KEY;
  }
}

describe('V4 Phase 4 — Enterprise Automation', () => {
  afterEach(() => {
    restoreQstashEnv();
  });

  it('provides 4 curated zero-cost business templates with valid DAGs and free-only tools/models', () => {
    expect(WORKFLOW_TEMPLATES).toHaveLength(4);
    const names = WORKFLOW_TEMPLATES.map((t) => t.name);
    expect(names).toEqual([
      'Technical SEO Audit',
      'Invoice GST Reconciliation',
      'Grounded Knowledge Q&A',
      'Lead Brief & Sales Proposal',
    ]);

    for (const tpl of WORKFLOW_TEMPLATES) {
      expect(workflowDefRecordSchema.safeParse(tpl).success).toBe(true);
      expect(workflowDefinitionSchema.safeParse(tpl).success).toBe(true);
      expect(validateWorkflowGraph(tpl).valid).toBe(true);
      expect(planParallelWorkflowBatches(tpl).valid).toBe(true);

      for (const node of tpl.nodes) {
        if (node.type === 'ai_model') {
          expect(node.data.tier).toBe('low');
        }
        if (node.type === 'mcp_tool' && node.data.toolId) {
          const tool = getRegisteredTool(node.data.toolId);
          expect(tool).not.toBeNull();
          expect(tool?.costTier).toBe('zero');
        }
      }
    }
  });

  it('plans parallel execution waves for branching DAGs and detects cycles', () => {
    const diamondGraph: Pick<WorkflowDefinition, 'nodes' | 'edges'> = {
      nodes: [
        { id: 'start', type: 'start', position: { x: 0, y: 0 }, data: { label: 'Start' } },
        { id: 'branch_b', type: 'mcp_tool', position: { x: 100, y: 100 }, data: { label: 'B' } },
        { id: 'branch_a', type: 'mcp_tool', position: { x: 100, y: 0 }, data: { label: 'A' } },
        { id: 'merge', type: 'transform', position: { x: 200, y: 50 }, data: { label: 'Merge' } },
        { id: 'done', type: 'output', position: { x: 300, y: 50 }, data: { label: 'Done' } },
      ],
      edges: [
        { id: 'e1', source: 'start', target: 'branch_b' },
        { id: 'e2', source: 'start', target: 'branch_a' },
        { id: 'e3', source: 'branch_a', target: 'merge' },
        { id: 'e4', source: 'branch_b', target: 'merge' },
        { id: 'e5', source: 'merge', target: 'done' },
      ],
    };

    const plan = planParallelWorkflowBatches(diamondGraph);
    expect(plan.valid).toBe(true);
    expect(plan.errors).toEqual([]);
    expect(plan.batches).toEqual([['start'], ['branch_a', 'branch_b'], ['merge'], ['done']]);

    const cyclicGraph: Pick<WorkflowDefinition, 'nodes' | 'edges'> = {
      nodes: [
        { id: 's', type: 'start', position: { x: 0, y: 0 }, data: { label: 'Start' } },
        { id: 'a', type: 'transform', position: { x: 100, y: 0 }, data: { label: 'A' } },
        { id: 'b', type: 'transform', position: { x: 200, y: 0 }, data: { label: 'B' } },
        { id: 'o', type: 'output', position: { x: 300, y: 0 }, data: { label: 'Out' } },
      ],
      edges: [
        { id: 'e1', source: 's', target: 'a' },
        { id: 'e2', source: 'a', target: 'b' },
        { id: 'e3', source: 'b', target: 'a' },
        { id: 'e4', source: 'b', target: 'o' },
      ],
    };

    const cyclicPlan = planParallelWorkflowBatches(cyclicGraph);
    expect(cyclicPlan.valid).toBe(false);
    expect(cyclicPlan.batches).toEqual([]);
    expect(cyclicPlan.errors[0]).toMatch(/cycle/i);
  });

  it('fails closed in isQstashConfigured when token or signing key are missing or placeholders', () => {
    delete process.env.QSTASH_TOKEN;
    delete process.env.QSTASH_CURRENT_SIGNING_KEY;
    expect(isQstashConfigured()).toBe(false);

    process.env.QSTASH_TOKEN = 'qstash-live-token-123';
    expect(isQstashConfigured()).toBe(false);

    process.env.QSTASH_CURRENT_SIGNING_KEY = 'your_signing_key_placeholder';
    expect(isQstashConfigured()).toBe(false);

    process.env.QSTASH_CURRENT_SIGNING_KEY = 'sig_live_abc123';
    expect(isQstashConfigured()).toBe(true);
  });

  it('validates persistent workflow_defs and workflow_runs Zod schemas strictly', () => {
    const validInput = workflowDefInputSchema.safeParse({
      workspaceId: 'ws-1',
      name: 'Nightly SEO Sweep',
      description: 'Checks homepage metadata on schedule.',
      triggerType: 'schedule',
      status: 'active',
      nodes: [
        { id: 'n1', type: 'start', position: { x: 0, y: 0 }, data: { label: 'Start' } },
        { id: 'n2', type: 'output', position: { x: 120, y: 0 }, data: { label: 'End' } },
      ],
      edges: [{ id: 'e1', source: 'n1', target: 'n2' }],
    });
    expect(validInput.success).toBe(true);

    const invalidTrigger = workflowDefInputSchema.safeParse({
      name: 'Bad Trigger',
      triggerType: 'cron_magic',
      nodes: [
        { id: 'n1', type: 'start', position: { x: 0, y: 0 }, data: { label: 'Start' } },
        { id: 'n2', type: 'output', position: { x: 120, y: 0 }, data: { label: 'End' } },
      ],
      edges: [{ id: 'e1', source: 'n1', target: 'n2' }],
    });
    expect(invalidTrigger.success).toBe(false);

    const validRun = workflowRunRecordSchema.safeParse({
      id: 'run-1',
      workflowId: 'tpl-technical-seo-audit',
      workspaceId: 'ws-1',
      ownerUid: 'user-1',
      status: 'awaiting_approval',
      completedNodeIds: ['n1', 'n2'],
      currentStep: 2,
      checkpointState: { pendingNodeId: 'n3' },
      createdAt: '2026-12-28T00:00:00.000Z',
      updatedAt: '2026-12-28T00:01:00.000Z',
    });
    expect(validRun.success).toBe(true);

    const invalidRun = workflowRunRecordSchema.safeParse({
      id: 'run-bad',
      workflowId: 'tpl-technical-seo-audit',
      workspaceId: null,
      ownerUid: 'user-1',
      status: 'paused_forever',
      completedNodeIds: [],
      currentStep: -1,
      checkpointState: null,
      createdAt: '2026-12-28T00:00:00.000Z',
      updatedAt: '2026-12-28T00:01:00.000Z',
    });
    expect(invalidRun.success).toBe(false);

    expect(
      workflowRunPatchSchema.safeParse({
        runId: 'run-1',
        action: 'cancel',
        reason: 'Superseded by newer run',
      }).success
    ).toBe(true);
    expect(
      workflowRunPatchSchema.safeParse({
        runId: 'run-1',
        action: 'delete',
      }).success
    ).toBe(false);
  });
});
