import { describe, expect, it } from 'vitest';
import {
  getGatewayLatencySnapshot,
  recordGatewayLatencySample,
  resetGatewayLatencySamples,
} from '@/lib/observability/metrics';
import { OWASP_LLM_CONTROLS } from '@/lib/security/redTeam';
import { clearWorkflowIdempotencyCache, executeWorkflow } from '@/lib/workflows/engine';
import type { WorkflowDefinition } from '@/lib/workflows/types';

describe('Sprint C regression suite (F-14, F-17, F-24)', () => {
  it('F-14: branches conditionally using edge labels and skips non-matching branch', async () => {
    clearWorkflowIdempotencyCache();
    const branching: WorkflowDefinition = {
      id: 'branch-test',
      name: 'Branch Test',
      version: 1,
      description: 'Validates true/false edge branching',
      nodes: [
        { id: 's', type: 'start', position: { x: 0, y: 0 }, data: { label: 'Start' } },
        {
          id: 'c',
          type: 'conditional',
          position: { x: 100, y: 0 },
          data: { label: 'Has urgent?', conditionContains: 'urgent' },
        },
        {
          id: 't',
          type: 'transform',
          position: { x: 220, y: -60 },
          data: { label: 'True path', template: 'TRUE_BRANCH' },
        },
        {
          id: 'f',
          type: 'transform',
          position: { x: 220, y: 60 },
          data: { label: 'False path', template: 'FALSE_BRANCH' },
        },
        { id: 'o', type: 'output', position: { x: 340, y: 0 }, data: { label: 'Out' } },
      ],
      edges: [
        { id: 'e1', source: 's', target: 'c' },
        { id: 'e2', source: 'c', target: 't', label: 'true' },
        { id: 'e3', source: 'c', target: 'f', label: 'false' },
        { id: 'e4', source: 't', target: 'o' },
        { id: 'e5', source: 'f', target: 'o' },
      ],
    };

    const urgentRes = await executeWorkflow({
      workflow: branching,
      inputText: 'This ticket is URGENT!',
      requestId: 'sc-branch-1',
      dryRunNoLlm: true,
    });
    expect(urgentRes.status).toBe('completed');
    expect(urgentRes.nodeLogs.find((n) => n.nodeId === 't')?.status).toBe('ok');
    expect(urgentRes.nodeLogs.find((n) => n.nodeId === 'f')?.status).toBe('skipped');

    const normalRes = await executeWorkflow({
      workflow: branching,
      inputText: 'Regular billing inquiry.',
      requestId: 'sc-branch-2',
      dryRunNoLlm: true,
    });
    expect(normalRes.status).toBe('completed');
    expect(normalRes.nodeLogs.find((n) => n.nodeId === 't')?.status).toBe('skipped');
    expect(normalRes.nodeLogs.find((n) => n.nodeId === 'f')?.status).toBe('ok');
  });

  it('preserves the chosen branch across an approval checkpoint', async () => {
    const workflow: WorkflowDefinition = {
      id: 'branch-approval',
      name: 'Branch approval',
      version: 1,
      description: 'Retains conditional state across a pause',
      nodes: [
        { id: 'start', type: 'start', position: { x: 0, y: 0 }, data: { label: 'Start' } },
        {
          id: 'condition',
          type: 'conditional',
          position: { x: 100, y: 0 },
          data: { label: 'Condition', conditionContains: 'urgent' },
        },
        {
          id: 'approval',
          type: 'human_approval',
          position: { x: 200, y: 0 },
          data: { label: 'Approval' },
        },
        {
          id: 'fallback',
          type: 'transform',
          position: { x: 200, y: 80 },
          data: { label: 'Fallback', template: 'fallback output' },
        },
        { id: 'output', type: 'output', position: { x: 300, y: 0 }, data: { label: 'Output' } },
      ],
      edges: [
        { id: 'e1', source: 'start', target: 'condition' },
        { id: 'e2', source: 'condition', target: 'approval', label: 'true' },
        { id: 'e3', source: 'condition', target: 'fallback', label: 'false' },
        { id: 'e4', source: 'approval', target: 'output' },
        { id: 'e5', source: 'fallback', target: 'output' },
      ],
    };
    const request = { workflow, requestId: 'branch-approval', userId: 'user-1', dryRunNoLlm: true };
    const paused = await executeWorkflow({ ...request, inputText: 'urgent' });
    expect(paused.status).toBe('awaiting_approval');
    expect(paused.nodeLogs.some(({ nodeId }) => nodeId === 'fallback')).toBe(false);

    const resumed = await executeWorkflow({
      ...request,
      inputText: '',
      resumeRunId: paused.runId,
      approvalDecision: 'approved',
    });
    expect(resumed.status).toBe('completed');
    expect(resumed.nodeLogs.find(({ nodeId }) => nodeId === 'fallback')?.status).toBe('skipped');
    expect(resumed.nodeLogs.find(({ nodeId }) => nodeId === 'output')?.status).toBe('ok');
    expect(resumed.finalOutput).not.toContain('fallback output');
  });

  it('F-14: runs bounded loop templates and schema-validates mcp_tool inputs', async () => {
    const loopWf: WorkflowDefinition = {
      id: 'loop-test',
      name: 'Loop Test',
      version: 1,
      description: 'Validates bounded loop template',
      nodes: [
        { id: 's', type: 'start', position: { x: 0, y: 0 }, data: { label: 'Start' } },
        {
          id: 'l',
          type: 'loop',
          position: { x: 100, y: 0 },
          data: { label: 'Loop 3x', maxIterations: 3, template: '{{prev}}-[{{iteration}}]' },
        },
        { id: 'o', type: 'output', position: { x: 200, y: 0 }, data: { label: 'Out' } },
      ],
      edges: [
        { id: 'e1', source: 's', target: 'l' },
        { id: 'e2', source: 'l', target: 'o' },
      ],
    };
    const loopRes = await executeWorkflow({
      workflow: loopWf,
      inputText: 'start',
      requestId: 'sc-loop',
      dryRunNoLlm: true,
    });
    expect(loopRes.status).toBe('completed');
    expect(loopRes.finalOutput).toBe('start-[1]-[2]-[3]');

    const badSeoTool: WorkflowDefinition = {
      id: 'seo-missing',
      name: 'SEO Missing Args',
      version: 1,
      description: 'Rejects missing URL/HTML for audit_seo_html',
      nodes: [
        { id: 's', type: 'start', position: { x: 0, y: 0 }, data: { label: 'Start' } },
        {
          id: 'm',
          type: 'mcp_tool',
          position: { x: 100, y: 0 },
          data: { label: 'SEO Tool', toolId: 'audit_seo_html' },
        },
        { id: 'o', type: 'output', position: { x: 200, y: 0 }, data: { label: 'Out' } },
      ],
      edges: [
        { id: 'e1', source: 's', target: 'm' },
        { id: 'e2', source: 'm', target: 'o' },
      ],
    };
    const badRes = await executeWorkflow({
      workflow: badSeoTool,
      inputText: 'plain text without url or html',
      requestId: 'sc-seo-bad',
      dryRunNoLlm: true,
    });
    expect(badRes.status).toBe('failed');
    expect(badRes.finalOutput).toMatch(/audit_seo_html requires/i);
  });

  it('F-14: scopes error_handler strictly to connected source nodes', async () => {
    const unconnectedHandler: WorkflowDefinition = {
      id: 'eh-scope',
      name: 'Error Scope',
      version: 1,
      description: 'Error handler only catches connected node errors',
      nodes: [
        { id: 's', type: 'start', position: { x: 0, y: 0 }, data: { label: 'Start' } },
        {
          id: 'ok',
          type: 'transform',
          position: { x: 100, y: 0 },
          data: { label: 'Safe', template: 'ok' },
        },
        {
          id: 'eh',
          type: 'error_handler',
          position: { x: 200, y: 0 },
          data: { label: 'Safe EH' },
        },
        {
          id: 'bad',
          type: 'json_parser',
          position: { x: 300, y: 0 },
          data: { label: 'Unprotected JSON' },
        },
        { id: 'o', type: 'output', position: { x: 400, y: 0 }, data: { label: 'Out' } },
      ],
      edges: [
        { id: 'e1', source: 's', target: 'ok' },
        { id: 'e2', source: 'ok', target: 'eh' },
        { id: 'e3', source: 'eh', target: 'bad' },
        { id: 'e4', source: 'bad', target: 'o' },
      ],
    };
    const res = await executeWorkflow({
      workflow: unconnectedHandler,
      inputText: 'not-json',
      requestId: 'sc-eh-scope',
      dryRunNoLlm: true,
    });
    expect(res.status).toBe('failed');
  });

  it('F-17: records real gateway latency samples in bounded ring buffer', () => {
    resetGatewayLatencySamples();
    expect(getGatewayLatencySnapshot().count).toBe(0);
    for (const ms of [100, 150, 200, 250, 500]) recordGatewayLatencySample(ms);
    const snap = getGatewayLatencySnapshot();
    expect(snap.count).toBe(5);
    expect(snap.minMs).toBe(100);
    expect(snap.maxMs).toBe(500);
    expect(snap.p50Ms).toBe(200);
    expect(snap.p95Ms).toBe(500);
  });

  it('F-24: reports LLM03 and LLM10 honestly as partial rather than mitigated', () => {
    const llm03 = OWASP_LLM_CONTROLS.find((c) => c.id === 'LLM03');
    const llm10 = OWASP_LLM_CONTROLS.find((c) => c.id === 'LLM10');
    expect(llm03?.controlStatus).toBe('partial');
    expect(llm10?.controlStatus).toBe('partial');
  });

  it('SEC-04: blocks exponential loop template amplification, skips branches transitively, and rejects unknown mcp_tool', async () => {
    clearWorkflowIdempotencyCache();
    const bombLoop: WorkflowDefinition = {
      id: 'loop-bomb',
      name: 'Loop Bomb',
      version: 1,
      description: 'Prevents exponential string expansion before replaceAll',
      nodes: [
        { id: 's', type: 'start', position: { x: 0, y: 0 }, data: { label: 'Start' } },
        {
          id: 'l',
          type: 'loop',
          position: { x: 100, y: 0 },
          data: {
            label: 'Amplify',
            maxIterations: 5,
            template: '{{prev}}{{prev}}{{prev}}{{prev}}',
          },
        },
        { id: 'o', type: 'output', position: { x: 200, y: 0 }, data: { label: 'Out' } },
      ],
      edges: [
        { id: 'e1', source: 's', target: 'l' },
        { id: 'e2', source: 'l', target: 'o' },
      ],
    };
    const bombRes = await executeWorkflow({
      workflow: bombLoop,
      inputText: 'x'.repeat(1_000),
      requestId: 'sec04-bomb',
      dryRunNoLlm: true,
    });
    expect(bombRes.status).toBe('failed');
    expect(bombRes.finalOutput).toMatch(/character safety limit/i);

    const transitiveBranch: WorkflowDefinition = {
      id: 'trans-branch',
      name: 'Transitive Branch',
      version: 1,
      description: 'Skips downstream nodes on false branch while keeping join output active',
      nodes: [
        { id: 's', type: 'start', position: { x: 0, y: 0 }, data: { label: 'Start' } },
        {
          id: 'c',
          type: 'conditional',
          position: { x: 100, y: 0 },
          data: { label: 'Check', conditionContains: 'yes' },
        },
        {
          id: 't',
          type: 'transform',
          position: { x: 200, y: -50 },
          data: { label: 'T', template: 'OK' },
        },
        {
          id: 'f1',
          type: 'transform',
          position: { x: 200, y: 50 },
          data: { label: 'F1', template: 'NO1' },
        },
        {
          id: 'f2',
          type: 'transform',
          position: { x: 300, y: 50 },
          data: { label: 'F2', template: 'NO2' },
        },
        { id: 'o', type: 'output', position: { x: 400, y: 0 }, data: { label: 'Out' } },
      ],
      edges: [
        { id: 'e1', source: 's', target: 'c' },
        { id: 'e2', source: 'c', target: 't', label: 'true' },
        { id: 'e3', source: 'c', target: 'f1', label: 'false' },
        { id: 'e4', source: 'f1', target: 'f2' },
        { id: 'e5', source: 't', target: 'o' },
        { id: 'e6', source: 'f2', target: 'o' },
      ],
    };
    const branchRes = await executeWorkflow({
      workflow: transitiveBranch,
      inputText: 'yes please',
      requestId: 'sec04-trans',
      dryRunNoLlm: true,
    });
    expect(branchRes.status).toBe('completed');
    expect(branchRes.nodeLogs.find((n) => n.nodeId === 't')?.status).toBe('ok');
    expect(branchRes.nodeLogs.find((n) => n.nodeId === 'f1')?.status).toBe('skipped');
    expect(branchRes.nodeLogs.find((n) => n.nodeId === 'f2')?.status).toBe('skipped');
    expect(branchRes.nodeLogs.find((n) => n.nodeId === 'o')?.status).toBe('ok');

    const unknownTool: WorkflowDefinition = {
      id: 'unknown-mcp',
      name: 'Unknown MCP',
      version: 1,
      description: 'Rejects unknown toolId',
      nodes: [
        { id: 's', type: 'start', position: { x: 0, y: 0 }, data: { label: 'Start' } },
        {
          id: 'm',
          type: 'mcp_tool',
          position: { x: 100, y: 0 },
          data: { label: 'Bad Tool', toolId: 'does_not_exist' },
        },
        { id: 'o', type: 'output', position: { x: 200, y: 0 }, data: { label: 'Out' } },
      ],
      edges: [
        { id: 'e1', source: 's', target: 'm' },
        { id: 'e2', source: 'm', target: 'o' },
      ],
    };
    const unknownRes = await executeWorkflow({
      workflow: unknownTool,
      inputText: 'hello world context text',
      requestId: 'sec04-mcp',
      dryRunNoLlm: true,
    });
    expect(unknownRes.status).toBe('failed');
    expect(unknownRes.finalOutput).toMatch(/Unknown MCP tool/i);
  });
});
