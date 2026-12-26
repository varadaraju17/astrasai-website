import type { WorkflowDefinition } from '@/lib/workflows/types';

export interface WorkflowValidationResult {
  valid: boolean;
  errors: string[];
  executionOrder: string[];
}

const MAX_LOOP_ITERATIONS = 5;

/**
 * Validates workflow graph integrity using Kahn's topological sort:
 * - Requires exactly one `start` node and at least one `output` node
 * - Rejects dangling edge references and cycles
 * - Enforces hard bounds on `loop.maxIterations`
 */
export function validateWorkflowGraph(workflow: WorkflowDefinition): WorkflowValidationResult {
  const errors: string[] = [];
  const nodeIds = new Set<string>();

  for (const node of workflow.nodes) {
    if (nodeIds.has(node.id)) {
      errors.push(`Duplicate node id: ${node.id}`);
    }
    nodeIds.add(node.id);
    if (node.type === 'loop') {
      const iters = node.data.maxIterations ?? 1;
      if (iters < 1 || iters > MAX_LOOP_ITERATIONS) {
        errors.push(`Loop node "${node.id}" exceeds maxIterations cap (${MAX_LOOP_ITERATIONS}).`);
      }
    }
    if (node.type === 'http_request' && node.data.url) {
      try {
        const parsed = new URL(node.data.url);
        if (parsed.protocol !== 'https:') {
          errors.push(`HTTP node "${node.id}" must use HTTPS.`);
        }
      } catch {
        errors.push(`HTTP node "${node.id}" has an invalid URL.`);
      }
    }
  }

  const starts = workflow.nodes.filter((n) => n.type === 'start');
  if (starts.length !== 1) {
    errors.push(`Workflow must have exactly one "start" node (found ${starts.length}).`);
  }
  const outputs = workflow.nodes.filter((n) => n.type === 'output');
  if (outputs.length < 1) {
    errors.push('Workflow must include at least one "output" node.');
  }

  const inDegree = new Map<string, number>();
  const adjacency = new Map<string, string[]>();
  for (const id of Array.from(nodeIds)) {
    inDegree.set(id, 0);
    adjacency.set(id, []);
  }

  for (const edge of workflow.edges) {
    if (!nodeIds.has(edge.source) || !nodeIds.has(edge.target)) {
      errors.push(`Edge "${edge.id}" references a missing node.`);
      continue;
    }
    if (edge.source === edge.target) {
      errors.push(`Self-loop detected on node "${edge.source}".`);
      continue;
    }
    adjacency.get(edge.source)!.push(edge.target);
    inDegree.set(edge.target, (inDegree.get(edge.target) ?? 0) + 1);
  }

  if (errors.length > 0) {
    return { valid: false, errors, executionOrder: [] };
  }

  // Kahn's algorithm for deterministic topological order & cycle detection
  const queue: string[] = [];
  inDegree.forEach((deg, id) => {
    if (deg === 0) queue.push(id);
  });
  queue.sort();

  const executionOrder: string[] = [];
  while (queue.length > 0) {
    const current = queue.shift()!;
    executionOrder.push(current);
    const nexts = (adjacency.get(current) ?? []).slice().sort();
    for (const next of nexts) {
      const nextDeg = (inDegree.get(next) ?? 0) - 1;
      inDegree.set(next, nextDeg);
      if (nextDeg === 0) queue.push(next);
    }
  }

  if (executionOrder.length !== nodeIds.size) {
    return {
      valid: false,
      errors: ['Workflow graph contains a cycle. Remove circular edges before running.'],
      executionOrder: [],
    };
  }

  return { valid: true, errors: [], executionOrder };
}
