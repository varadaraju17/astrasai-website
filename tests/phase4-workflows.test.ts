import { beforeEach, describe, expect, it } from 'vitest';
import { clearWorkflowIdempotencyCache, executeWorkflow } from '@/lib/workflows/engine';
import { WORKFLOW_TEMPLATES } from '@/lib/workflows/templates';
import {
  WORKFLOW_NODE_TYPES,
  workflowDefinitionSchema,
  type WorkflowDefinition,
} from '@/lib/workflows/types';
import { validateWorkflowGraph } from '@/lib/workflows/validator';

describe('Phase 4 Workflow Validator & Node Types', () => {
  it('supports all 16 required node types and validates starter templates', () => {
    expect(WORKFLOW_NODE_TYPES.length).toBe(16);
    for (const tpl of WORKFLOW_TEMPLATES) {
      expect(workflowDefinitionSchema.safeParse(tpl).success).toBe(true);
      const val = validateWorkflowGraph(tpl);
      expect(val.valid).toBe(true);
      expect(val.executionOrder.length).toBe(tpl.nodes.length);
    }
  });

  it('rejects cycles, missing start, and over-limit loops', () => {
    const cyclic: WorkflowDefinition = {
      id: 'cyc',
      name: 'Cyclic',
      version: 1,
      description: 'Test',
      nodes: [
        { id: 'a', type: 'start', position: { x: 0, y: 0 }, data: { label: 'Start' } },
        { id: 'b', type: 'transform', position: { x: 100, y: 0 }, data: { label: 'T1' } },
        { id: 'c', type: 'output', position: { x: 200, y: 0 }, data: { label: 'Out' } },
      ],
      edges: [
        { id: 'e1', source: 'a', target: 'b' },
        { id: 'e2', source: 'b', target: 'a' },
        { id: 'e3', source: 'b', target: 'c' },
      ],
    };
    expect(validateWorkflowGraph(cyclic).valid).toBe(false);

    const noStart: WorkflowDefinition = {
      id: 'ns',
      name: 'No Start',
      version: 1,
      description: 'Test',
      nodes: [
        { id: 'a', type: 'transform', position: { x: 0, y: 0 }, data: { label: 'T' } },
        { id: 'b', type: 'output', position: { x: 100, y: 0 }, data: { label: 'O' } },
      ],
      edges: [{ id: 'e1', source: 'a', target: 'b' }],
    };
    expect(validateWorkflowGraph(noStart).valid).toBe(false);

    const unboundedLoop: WorkflowDefinition = {
      id: 'lp',
      name: 'Bad Loop',
      version: 1,
      description: 'Test',
      nodes: [
        { id: 's', type: 'start', position: { x: 0, y: 0 }, data: { label: 'Start' } },
        {
          id: 'l',
          type: 'loop',
          position: { x: 100, y: 0 },
          data: { label: 'Loop', maxIterations: 20 },
        },
        { id: 'o', type: 'output', position: { x: 200, y: 0 }, data: { label: 'Out' } },
      ],
      edges: [
        { id: 'e1', source: 's', target: 'l' },
        { id: 'e2', source: 'l', target: 'o' },
      ],
    };
    expect(validateWorkflowGraph(unboundedLoop).valid).toBe(false);
  });
});

describe('Phase 4 Workflow Execution Engine', () => {
  beforeEach(() => {
    clearWorkflowIdempotencyCache();
  });

  it('pauses at human_approval checkpoint and completes when approved', async () => {
    const tpl = WORKFLOW_TEMPLATES[0];
    const paused = await executeWorkflow({
      workflow: tpl,
      inputText: 'According to the 2026 report, growth reached 42%.',
      requestId: 'wf-1',
      dryRunNoLlm: true,
    });
    expect(paused.status).toBe('awaiting_approval');
    expect(paused.checkpointNodeId).toBe('n5');
    expect(paused.actualCostUsd).toBe(0);

    const approved = await executeWorkflow({
      workflow: tpl,
      inputText: 'According to the 2026 report, growth reached 42%.',
      requestId: 'wf-2',
      resumeRunId: paused.runId,
      approvalDecision: 'approved',
      dryRunNoLlm: true,
    });
    expect(approved.status).toBe('completed');
    expect(approved.totalTokensUsed).toBe(0);
    expect(approved.nodeLogs.length).toBe(tpl.nodes.length);
  });

  it('deduplicates identical retries and rejects conflicting payloads for the same idempotencyKey', async () => {
    const tpl = WORKFLOW_TEMPLATES[1];
    const first = await executeWorkflow({
      workflow: tpl,
      inputText: 'Customer asks about refund policy within 7 business days.',
      requestId: 'wf-3',
      idempotencyKey: 'idem-key-12345',
      dryRunNoLlm: true,
    });
    const duplicate = await executeWorkflow({
      workflow: tpl,
      inputText: 'Customer asks about refund policy within 7 business days.',
      requestId: 'wf-4',
      idempotencyKey: 'idem-key-12345',
      dryRunNoLlm: true,
    });
    const conflicting = await executeWorkflow({
      workflow: tpl,
      inputText: 'Different payload must be rejected as conflict.',
      requestId: 'wf-5',
      idempotencyKey: 'idem-key-12345',
      dryRunNoLlm: true,
    });
    expect(first.status).toBe('completed');
    expect(duplicate.deduplicated).toBe(true);
    expect(duplicate.runId).toBe(first.runId);
    expect(conflicting.status).toBe('failed');
    expect(conflicting.conflict).toBe(true);
  });

  it('retries failing nodes and recovers via error_handler', async () => {
    const recoverable: WorkflowDefinition = {
      id: 'rec',
      name: 'Recoverable',
      version: 1,
      description: 'Tests retry + recovery',
      nodes: [
        { id: 's', type: 'start', position: { x: 0, y: 0 }, data: { label: 'Start' } },
        {
          id: 'j',
          type: 'json_parser',
          position: { x: 100, y: 0 },
          data: { label: 'Parse JSON', retries: 1, backoffMs: 5 },
        },
        {
          id: 'e',
          type: 'error_handler',
          position: { x: 200, y: 0 },
          data: { label: 'Error Handler' },
        },
        { id: 'o', type: 'output', position: { x: 300, y: 0 }, data: { label: 'Out' } },
      ],
      edges: [
        { id: 'e1', source: 's', target: 'j' },
        { id: 'e2', source: 'j', target: 'e' },
        { id: 'e3', source: 'e', target: 'o' },
      ],
    };
    const res = await executeWorkflow({
      workflow: recoverable,
      inputText: 'not valid json',
      requestId: 'wf-5',
      dryRunNoLlm: true,
    });
    expect(res.status).toBe('completed');
    expect(res.nodeLogs[1].status).toBe('failed');
    expect(res.nodeLogs[1].attempts).toBe(2);
    expect(res.nodeLogs[2].status).toBe('recovered');
  });
});
