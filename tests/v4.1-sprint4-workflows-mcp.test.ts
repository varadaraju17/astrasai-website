import { describe, expect, it } from 'vitest';
import { getRegisteredTool } from '@/lib/agent/tools/registry';
import {
  authorizeMcpConnectorCall,
  listVerifiedMcpConnectors,
  sanitizeMcpToolOutput,
} from '@/lib/v4/mcpMarketplace';
import { executeParallelWorkflowWaves } from '@/lib/v4/workflowRunner';
import type { WorkflowEdgeDef, WorkflowNodeDef } from '@/lib/workflows/types';

function makeNode(
  id: string,
  type: WorkflowNodeDef['type'] = 'transform',
  extra?: Partial<WorkflowNodeDef['data']>
): WorkflowNodeDef {
  return {
    id,
    type,
    position: { x: 0, y: 0 },
    data: { label: id, ...extra },
  };
}

describe('V4.1 Sprint 4 — Parallel Workflow Waves & Verified MCP Marketplace', () => {
  it('executes independent DAG branches concurrently in topological waves with timelines', async () => {
    const nodes: WorkflowNodeDef[] = [
      makeNode('start', 'start'),
      makeNode('branch_a', 'mcp_tool'),
      makeNode('branch_b', 'mcp_tool'),
      makeNode('merge', 'transform'),
      makeNode('done', 'output'),
    ];
    const edges: WorkflowEdgeDef[] = [
      { id: 'e1', source: 'start', target: 'branch_a' },
      { id: 'e2', source: 'start', target: 'branch_b' },
      { id: 'e3', source: 'branch_a', target: 'merge' },
      { id: 'e4', source: 'branch_b', target: 'merge' },
      { id: 'e5', source: 'merge', target: 'done' },
    ];

    let activeInWave1 = 0;
    let maxConcurrentInWave1 = 0;

    const result = await executeParallelWorkflowWaves<string>({
      nodes,
      edges,
      executeNode: async ({ node, outputsByNodeId }) => {
        if (node.id === 'branch_a' || node.id === 'branch_b') {
          activeInWave1 += 1;
          maxConcurrentInWave1 = Math.max(maxConcurrentInWave1, activeInWave1);
          await new Promise((resolve) => setTimeout(resolve, 25));
          activeInWave1 -= 1;
          return `${outputsByNodeId.start}->${node.id}`;
        }
        if (node.id === 'merge') {
          return `${outputsByNodeId.branch_a}+${outputsByNodeId.branch_b}`;
        }
        if (node.id === 'done') {
          return `final:${outputsByNodeId.merge}`;
        }
        return 'seed';
      },
    });

    expect(result.status).toBe('completed');
    expect(result.aborted).toBe(false);
    expect(result.waves).toEqual([['start'], ['branch_a', 'branch_b'], ['merge'], ['done']]);
    expect(maxConcurrentInWave1).toBe(2);
    expect(result.results.done).toBe('final:seed->branch_a+seed->branch_b');
    expect(result.timeline).toHaveLength(5);
    for (const entry of result.timeline) {
      expect(entry.status).toBe('completed');
      expect(entry.attempts).toBe(1);
      expect(entry.durationMs).toBeGreaterThanOrEqual(0);
      expect(Date.parse(entry.startedAt)).not.toBeNaN();
      expect(Date.parse(entry.finishedAt)).not.toBeNaN();
    }
  });

  it('skips conditional branches via shouldRun and propagates dead-branch skips without blocking active merges', async () => {
    const nodes: WorkflowNodeDef[] = [
      makeNode('start', 'start'),
      makeNode('skip_branch', 'conditional'),
      makeNode('skip_leaf', 'transform'),
      makeNode('active_branch', 'transform'),
      makeNode('merge', 'output'),
    ];
    const edges: WorkflowEdgeDef[] = [
      { id: 'e1', source: 'start', target: 'skip_branch' },
      { id: 'e2', source: 'skip_branch', target: 'skip_leaf' },
      { id: 'e3', source: 'start', target: 'active_branch' },
      { id: 'e4', source: 'skip_leaf', target: 'merge' },
      { id: 'e5', source: 'active_branch', target: 'merge' },
    ];

    const executedIds: string[] = [];

    const result = await executeParallelWorkflowWaves<string>({
      nodes,
      edges,
      shouldRun: ({ node }) => node.id !== 'skip_branch',
      executeNode: async ({ node }) => {
        executedIds.push(node.id);
        return `ok:${node.id}`;
      },
    });

    expect(result.status).toBe('completed');
    expect(executedIds).toEqual(['start', 'active_branch', 'merge']);
    expect(result.skippedNodeIds).toEqual(['skip_branch', 'skip_leaf']);
    expect(result.results.merge).toBe('ok:merge');
    expect(result.timeline.find((t) => t.nodeId === 'skip_branch')?.attempts).toBe(0);
    expect(result.timeline.find((t) => t.nodeId === 'skip_leaf')?.status).toBe('skipped');
  });

  it('retries failed nodes with bounded exponential backoff and fails after exhausting retries', async () => {
    const nodes: WorkflowNodeDef[] = [makeNode('start', 'start'), makeNode('flaky', 'mcp_tool')];
    const edges: WorkflowEdgeDef[] = [{ id: 'e1', source: 'start', target: 'flaky' }];

    const attemptTimestamps: number[] = [];
    const recovered = await executeParallelWorkflowWaves<string>({
      nodes,
      edges,
      maxRetries: 2,
      baseDelayMs: 20,
      executeNode: async ({ node, attempt }) => {
        if (node.id === 'flaky') {
          attemptTimestamps.push(Date.now());
          if (attempt < 3) {
            throw new Error(`Transient error on attempt ${attempt}`);
          }
          return 'recovered-on-3rd';
        }
        return 'ok';
      },
    });

    expect(recovered.status).toBe('completed');
    expect(recovered.results.flaky).toBe('recovered-on-3rd');
    expect(recovered.timeline.find((t) => t.nodeId === 'flaky')?.attempts).toBe(3);
    expect(attemptTimestamps).toHaveLength(3);
    // Exponential backoff: 20ms after attempt 1, 40ms after attempt 2 (>= 50ms total spacing).
    expect(attemptTimestamps[2] - attemptTimestamps[0]).toBeGreaterThanOrEqual(45);

    let permanentAttempts = 0;
    const failed = await executeParallelWorkflowWaves<string>({
      nodes,
      edges,
      maxRetries: 99, // bounded to MAX_BOUNDED_RETRIES (5) => 6 total attempts max
      baseDelayMs: 1,
      executeNode: async ({ node }) => {
        if (node.id === 'flaky') {
          permanentAttempts += 1;
          throw new Error('Permanent downstream outage');
        }
        return 'ok';
      },
    });

    expect(failed.status).toBe('failed');
    expect(permanentAttempts).toBe(6);
    expect(failed.failedNodeIds).toEqual(['flaky']);
    expect(failed.errors[0]).toContain('Permanent downstream outage');
  });

  it('cancels execution cleanly via AbortSignal during wave or backoff sleep', async () => {
    const controller = new AbortController();
    const nodes: WorkflowNodeDef[] = [
      makeNode('start', 'start'),
      makeNode('slow', 'mcp_tool'),
      makeNode('after', 'output'),
    ];
    const edges: WorkflowEdgeDef[] = [
      { id: 'e1', source: 'start', target: 'slow' },
      { id: 'e2', source: 'slow', target: 'after' },
    ];

    const executed: string[] = [];
    const result = await executeParallelWorkflowWaves<string>({
      nodes,
      edges,
      maxRetries: 3,
      baseDelayMs: 500,
      signal: controller.signal,
      executeNode: async ({ node }) => {
        executed.push(node.id);
        if (node.id === 'slow') {
          setTimeout(() => controller.abort(), 15);
          throw new Error('Trigger backoff then abort');
        }
        return 'ok';
      },
    });

    expect(result.status).toBe('cancelled');
    expect(result.aborted).toBe(true);
    expect(executed).toEqual(['start', 'slow']);
    expect(result.timeline.some((entry) => entry.nodeId === 'after')).toBe(false);
    expect(result.timeline.find((entry) => entry.nodeId === 'slow')?.status).toBe('cancelled');
  });

  it('lists only verified zero-cost built-in MCP connectors and enforces role authorization', () => {
    const connectors = listVerifiedMcpConnectors();
    expect(connectors.length).toBeGreaterThanOrEqual(4);
    expect(connectors.map((c) => c.id)).toEqual([
      'audit_seo_html',
      'extract_claim_evidence',
      'audit_invoice_csv',
      'search_supplied_text',
    ]);

    for (const connector of connectors) {
      expect(connector.costTier).toBe('zero');
      expect(connector.verified).toBe(true);
      expect(connector.builtin).toBe(true);
      const tool = getRegisteredTool(connector.id);
      expect(tool).not.toBeNull();
      expect(tool?.costTier).toBe('zero');
      expect(tool?.exposeOverMcp).toBe(true);
    }

    expect(authorizeMcpConnectorCall('audit_seo_html', 'editor').allowed).toBe(true);
    expect(authorizeMcpConnectorCall('audit_seo_html', 'admin').allowed).toBe(true);
    expect(authorizeMcpConnectorCall('audit_seo_html', 'owner').allowed).toBe(true);

    const viewerCheck = authorizeMcpConnectorCall('audit_seo_html', 'viewer');
    expect(viewerCheck.allowed).toBe(false);
    expect(viewerCheck.reason).toMatch(/viewer/i);

    expect(authorizeMcpConnectorCall('audit_seo_html', undefined).allowed).toBe(false);
    expect(authorizeMcpConnectorCall('audit_seo_html', 'guest').allowed).toBe(false);
    expect(authorizeMcpConnectorCall('fake_external_crm', 'owner').allowed).toBe(false);
  });

  it('tags MCP tool output as untrustedExternalData and recursively strips control chars', () => {
    const rawPayload = {
      title: 'Audit\u0000 Report\u0007\u001b',
      notes: 'Line 1\n\tIndented\r\nLine 2\u007f\u009b',
      items: ['ok', 'bad\u0001text\u0008'],
      'bad\u0002key': 'value',
    };

    const sanitized = sanitizeMcpToolOutput(rawPayload);
    expect(sanitized.untrustedExternalData).toBe(true);
    expect(sanitized.sanitized).toBe(true);
    expect(sanitized.strippedControlCharsCount).toBe(8);
    expect(sanitized.data).toEqual({
      title: 'Audit Report',
      notes: 'Line 1\n\tIndented\r\nLine 2',
      items: ['ok', 'badtext'],
      badkey: 'value',
    });
  });
});
