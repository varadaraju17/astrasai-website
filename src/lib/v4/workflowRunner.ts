import { planParallelWorkflowBatches } from '@/lib/v4/workflowStore';
import type { WorkflowEdgeDef, WorkflowNodeDef } from '@/lib/workflows/types';

const MAX_BOUNDED_RETRIES = 5;
const MAX_BASE_DELAY_MS = 2_000;
const MAX_BACKOFF_DELAY_MS = 10_000;

export type WorkflowNodeTimelineStatus = 'completed' | 'skipped' | 'failed' | 'cancelled';
export type WorkflowWaveRunStatus = 'completed' | 'failed' | 'cancelled';

export interface WorkflowNodeTimelineEntry<TOutput = unknown> {
  nodeId: string;
  waveIndex: number;
  status: WorkflowNodeTimelineStatus;
  attempts: number;
  startedAt: string;
  finishedAt: string;
  durationMs: number;
  output?: TOutput;
  error?: string;
}

export interface WorkflowNodeExecutionContext<TOutput = unknown> {
  node: WorkflowNodeDef;
  waveIndex: number;
  attempt: number;
  outputsByNodeId: Readonly<Record<string, TOutput>>;
  signal?: AbortSignal;
}

export interface WorkflowNodeConditionContext<TOutput = unknown> {
  node: WorkflowNodeDef;
  waveIndex: number;
  outputsByNodeId: Readonly<Record<string, TOutput>>;
  timelineByNodeId: Readonly<Record<string, WorkflowNodeTimelineEntry<TOutput>>>;
}

export interface ExecuteParallelWorkflowWavesParams<TOutput = unknown> {
  nodes: WorkflowNodeDef[];
  edges: WorkflowEdgeDef[];
  executeNode: (ctx: WorkflowNodeExecutionContext<TOutput>) => Promise<TOutput>;
  shouldRun?: (ctx: WorkflowNodeConditionContext<TOutput>) => boolean | Promise<boolean>;
  maxRetries?: number;
  baseDelayMs?: number;
  signal?: AbortSignal;
}

export interface ParallelWorkflowExecutionResult<TOutput = unknown> {
  status: WorkflowWaveRunStatus;
  waves: string[][];
  timeline: WorkflowNodeTimelineEntry<TOutput>[];
  results: Record<string, TOutput>;
  skippedNodeIds: string[];
  failedNodeIds: string[];
  errors: string[];
  totalDurationMs: number;
  aborted: boolean;
}

function clampBoundedInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.floor(value)));
}

function formatErrorMessage(err: unknown): string {
  if (err instanceof Error && err.message.trim()) return err.message.trim();
  return 'Node execution failed.';
}

async function sleepWithAbort(ms: number, signal?: AbortSignal): Promise<boolean> {
  if (signal?.aborted) return false;
  if (ms <= 0) return true;

  return new Promise<boolean>((resolve) => {
    const onAbort = () => {
      clearTimeout(timer);
      resolve(false);
    };

    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve(!signal?.aborted);
    }, ms);

    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function buildIncomingSourcesMap(
  nodes: readonly WorkflowNodeDef[],
  edges: readonly WorkflowEdgeDef[]
): Map<string, string[]> {
  const incoming = new Map<string, string[]>();
  for (const node of nodes) {
    incoming.set(node.id, []);
  }
  for (const edge of edges) {
    incoming.get(edge.target)?.push(edge.source);
  }
  return incoming;
}

/**
 * Executes a validated workflow DAG in deterministic parallel waves using
 * `planParallelWorkflowBatches`, supporting conditional branch skipping,
 * bounded exponential backoff retries, per-node timelines, and AbortSignal.
 */
export async function executeParallelWorkflowWaves<TOutput = unknown>(
  params: ExecuteParallelWorkflowWavesParams<TOutput>
): Promise<ParallelWorkflowExecutionResult<TOutput>> {
  const runStartedMs = Date.now();
  const plan = planParallelWorkflowBatches({ nodes: params.nodes, edges: params.edges });

  if (!plan.valid) {
    return {
      status: 'failed',
      waves: [],
      timeline: [],
      results: {},
      skippedNodeIds: [],
      failedNodeIds: [],
      errors: plan.errors,
      totalDurationMs: Date.now() - runStartedMs,
      aborted: false,
    };
  }

  if (params.signal?.aborted) {
    return {
      status: 'cancelled',
      waves: plan.batches,
      timeline: [],
      results: {},
      skippedNodeIds: [],
      failedNodeIds: [],
      errors: ['Workflow execution cancelled.'],
      totalDurationMs: Date.now() - runStartedMs,
      aborted: true,
    };
  }

  const nodeMap = new Map<string, WorkflowNodeDef>(params.nodes.map((node) => [node.id, node]));
  const incomingSources = buildIncomingSourcesMap(params.nodes, params.edges);
  const results: Record<string, TOutput> = {};
  const timeline: WorkflowNodeTimelineEntry<TOutput>[] = [];
  const timelineByNodeId: Record<string, WorkflowNodeTimelineEntry<TOutput>> = {};
  const skippedNodeIds: string[] = [];
  const failedNodeIds: string[] = [];
  const errors: string[] = [];

  for (let waveIndex = 0; waveIndex < plan.batches.length; waveIndex++) {
    if (params.signal?.aborted) {
      errors.push('Workflow execution cancelled.');
      return {
        status: 'cancelled',
        waves: plan.batches,
        timeline,
        results,
        skippedNodeIds,
        failedNodeIds,
        errors,
        totalDurationMs: Date.now() - runStartedMs,
        aborted: true,
      };
    }

    const waveIds = plan.batches[waveIndex];
    const outputsSnapshot: Readonly<Record<string, TOutput>> = { ...results };
    const timelineSnapshot: Readonly<Record<string, WorkflowNodeTimelineEntry<TOutput>>> = {
      ...timelineByNodeId,
    };

    const waveEntries = await Promise.all(
      waveIds.map(async (nodeId): Promise<WorkflowNodeTimelineEntry<TOutput>> => {
        const node = nodeMap.get(nodeId)!;
        const nodeStartMs = Date.now();
        const startedAt = new Date(nodeStartMs).toISOString();

        if (params.signal?.aborted) {
          const finishedAt = new Date().toISOString();
          return {
            nodeId,
            waveIndex,
            status: 'cancelled',
            attempts: 0,
            startedAt,
            finishedAt,
            durationMs: Date.now() - nodeStartMs,
            error: 'Workflow execution cancelled.',
          };
        }

        const parents = incomingSources.get(nodeId) ?? [];
        const allParentsSkipped =
          parents.length > 0 &&
          parents.every((parentId) => timelineSnapshot[parentId]?.status === 'skipped');

        let shouldExecute = !allParentsSkipped;
        if (shouldExecute && params.shouldRun) {
          try {
            shouldExecute = Boolean(
              await params.shouldRun({
                node,
                waveIndex,
                outputsByNodeId: outputsSnapshot,
                timelineByNodeId: timelineSnapshot,
              })
            );
          } catch (err) {
            const finishedAt = new Date().toISOString();
            return {
              nodeId,
              waveIndex,
              status: 'failed',
              attempts: 0,
              startedAt,
              finishedAt,
              durationMs: Date.now() - nodeStartMs,
              error: formatErrorMessage(err),
            };
          }
        }

        if (params.signal?.aborted) {
          const finishedAt = new Date().toISOString();
          return {
            nodeId,
            waveIndex,
            status: 'cancelled',
            attempts: 0,
            startedAt,
            finishedAt,
            durationMs: Date.now() - nodeStartMs,
            error: 'Workflow execution cancelled.',
          };
        }

        if (!shouldExecute) {
          const finishedAt = new Date().toISOString();
          return {
            nodeId,
            waveIndex,
            status: 'skipped',
            attempts: 0,
            startedAt,
            finishedAt,
            durationMs: Date.now() - nodeStartMs,
          };
        }

        const nodeMaxRetries = clampBoundedInt(
          params.maxRetries ?? node.data.retries ?? 0,
          0,
          MAX_BOUNDED_RETRIES
        );
        const nodeBaseDelayMs = clampBoundedInt(
          params.baseDelayMs ?? node.data.backoffMs ?? 50,
          0,
          MAX_BASE_DELAY_MS
        );

        let attempts = 0;
        let lastError = 'Node execution failed.';

        for (let attempt = 1; attempt <= 1 + nodeMaxRetries; attempt++) {
          if (params.signal?.aborted) {
            const finishedAt = new Date().toISOString();
            return {
              nodeId,
              waveIndex,
              status: 'cancelled',
              attempts,
              startedAt,
              finishedAt,
              durationMs: Date.now() - nodeStartMs,
              error: 'Workflow execution cancelled.',
            };
          }

          attempts = attempt;
          try {
            const output = await params.executeNode({
              node,
              waveIndex,
              attempt,
              outputsByNodeId: outputsSnapshot,
              signal: params.signal,
            });
            const finishedAt = new Date().toISOString();
            return {
              nodeId,
              waveIndex,
              status: 'completed',
              attempts,
              startedAt,
              finishedAt,
              durationMs: Date.now() - nodeStartMs,
              output,
            };
          } catch (err) {
            if (params.signal?.aborted) {
              const finishedAt = new Date().toISOString();
              return {
                nodeId,
                waveIndex,
                status: 'cancelled',
                attempts,
                startedAt,
                finishedAt,
                durationMs: Date.now() - nodeStartMs,
                error: 'Workflow execution cancelled.',
              };
            }

            lastError = formatErrorMessage(err);
            if (attempt <= nodeMaxRetries) {
              const backoffDelay = Math.min(
                MAX_BACKOFF_DELAY_MS,
                nodeBaseDelayMs * 2 ** (attempt - 1)
              );
              const continued = await sleepWithAbort(backoffDelay, params.signal);
              if (!continued) {
                const finishedAt = new Date().toISOString();
                return {
                  nodeId,
                  waveIndex,
                  status: 'cancelled',
                  attempts,
                  startedAt,
                  finishedAt,
                  durationMs: Date.now() - nodeStartMs,
                  error: 'Workflow execution cancelled.',
                };
              }
            }
          }
        }

        const finishedAt = new Date().toISOString();
        return {
          nodeId,
          waveIndex,
          status: 'failed',
          attempts,
          startedAt,
          finishedAt,
          durationMs: Date.now() - nodeStartMs,
          error: lastError,
        };
      })
    );

    let waveFailed = false;
    let waveCancelled = Boolean(params.signal?.aborted);

    for (const entry of waveEntries) {
      timeline.push(entry);
      timelineByNodeId[entry.nodeId] = entry;

      if (entry.status === 'completed' && entry.output !== undefined) {
        results[entry.nodeId] = entry.output;
      } else if (entry.status === 'skipped') {
        skippedNodeIds.push(entry.nodeId);
      } else if (entry.status === 'failed') {
        waveFailed = true;
        failedNodeIds.push(entry.nodeId);
        if (entry.error) errors.push(`${entry.nodeId}: ${entry.error}`);
      } else if (entry.status === 'cancelled') {
        waveCancelled = true;
      }
    }

    if (waveCancelled) {
      if (!errors.includes('Workflow execution cancelled.')) {
        errors.push('Workflow execution cancelled.');
      }
      return {
        status: 'cancelled',
        waves: plan.batches,
        timeline,
        results,
        skippedNodeIds,
        failedNodeIds,
        errors,
        totalDurationMs: Date.now() - runStartedMs,
        aborted: true,
      };
    }

    if (waveFailed) {
      return {
        status: 'failed',
        waves: plan.batches,
        timeline,
        results,
        skippedNodeIds,
        failedNodeIds,
        errors,
        totalDurationMs: Date.now() - runStartedMs,
        aborted: false,
      };
    }
  }

  return {
    status: 'completed',
    waves: plan.batches,
    timeline,
    results,
    skippedNodeIds,
    failedNodeIds,
    errors,
    totalDurationMs: Date.now() - runStartedMs,
    aborted: false,
  };
}
