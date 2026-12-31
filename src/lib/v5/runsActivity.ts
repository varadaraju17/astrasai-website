import type { WorkflowRunRecord, WorkflowRunStatus } from '@/lib/v4/workflowStore';

export type ActivityRunKind = 'workflow' | 'agent';

export type ActivityStatusFilter = 'all' | WorkflowRunStatus;

export interface ActivityRunActions {
  canApprove: boolean;
  canCancel: boolean;
  canResume: boolean;
  canRetry: boolean;
}

export interface ActivityRunItem {
  id: string;
  kind: ActivityRunKind;
  title: string;
  workflowId: string;
  workspaceId: string | null;
  status: WorkflowRunStatus;
  statusLabel: string;
  currentStep: number;
  completedNodeIds: string[];
  checkpointState: Record<string, unknown> | null;
  provider: string;
  modelId: string;
  tokensUsed: number | null;
  estimatedCostUsd: number;
  createdAt: string;
  updatedAt: string;
  actions: ActivityRunActions;
}

export interface ActivityRunSummary {
  total: number;
  running: number;
  awaitingApproval: number;
  completed: number;
  failed: number;
  cancelled: number;
  recordedTokens: number;
}

function readStringField(
  state: Record<string, unknown> | null,
  keys: readonly string[]
): string | null {
  if (!state) return null;
  for (const key of keys) {
    const val = state[key];
    if (typeof val === 'string' && val.trim().length > 0) {
      return val.trim();
    }
  }
  return null;
}

function readNumberField(
  state: Record<string, unknown> | null,
  keys: readonly string[]
): number | null {
  if (!state) return null;
  for (const key of keys) {
    const val = state[key];
    if (typeof val === 'number' && Number.isFinite(val) && val >= 0) {
      return Math.round(val);
    }
  }
  return null;
}

export function getActivityRunActions(status: WorkflowRunStatus): ActivityRunActions {
  return {
    canApprove: status === 'awaiting_approval',
    canCancel: status === 'running' || status === 'awaiting_approval',
    canResume: status === 'awaiting_approval',
    canRetry: status === 'failed' || status === 'cancelled',
  };
}

export function toActivityRunItem(run: WorkflowRunRecord): ActivityRunItem {
  const checkpoint = run.checkpointState;
  const provider =
    readStringField(checkpoint, ['provider', 'providerId']) ?? 'deterministic / free-tier';
  const modelId = readStringField(checkpoint, ['modelId', 'model']) ?? 'n/a';
  const tokensUsed = readNumberField(checkpoint, ['totalTokensUsed', 'tokensUsed', 'tokens']);
  const displayName =
    readStringField(checkpoint, ['workflowName', 'agentName', 'title']) ?? run.workflowId;
  const kindField = readStringField(checkpoint, ['kind']);
  const originalStatus = readStringField(checkpoint, ['originalStatus']);

  return {
    id: run.id,
    kind: kindField === 'agent' || run.workflowId.startsWith('agent-') ? 'agent' : 'workflow',
    title: displayName,
    workflowId: run.workflowId,
    workspaceId: run.workspaceId,
    status: run.status,
    statusLabel: (originalStatus ?? run.status).replaceAll('_', ' '),
    currentStep: run.currentStep,
    completedNodeIds: [...run.completedNodeIds],
    checkpointState: checkpoint,
    provider,
    modelId,
    tokensUsed,
    estimatedCostUsd: 0,
    createdAt: run.createdAt,
    updatedAt: run.updatedAt,
    actions: getActivityRunActions(run.status),
  };
}

export function filterActivityRuns(
  runs: readonly ActivityRunItem[],
  statusFilter: ActivityStatusFilter,
  query: string
): ActivityRunItem[] {
  const q = query.trim().toLowerCase();
  return runs.filter((run) => {
    if (statusFilter !== 'all' && run.status !== statusFilter) return false;
    if (!q) return true;
    return (
      run.title.toLowerCase().includes(q) ||
      run.workflowId.toLowerCase().includes(q) ||
      run.id.toLowerCase().includes(q) ||
      run.provider.toLowerCase().includes(q) ||
      run.modelId.toLowerCase().includes(q)
    );
  });
}

export function summarizeActivityRuns(runs: readonly ActivityRunItem[]): ActivityRunSummary {
  const summary: ActivityRunSummary = {
    total: runs.length,
    running: 0,
    awaitingApproval: 0,
    completed: 0,
    failed: 0,
    cancelled: 0,
    recordedTokens: 0,
  };

  for (const run of runs) {
    if (run.status === 'running') summary.running += 1;
    else if (run.status === 'awaiting_approval') summary.awaitingApproval += 1;
    else if (run.status === 'completed') summary.completed += 1;
    else if (run.status === 'failed') summary.failed += 1;
    else if (run.status === 'cancelled') summary.cancelled += 1;

    if (typeof run.tokensUsed === 'number' && Number.isFinite(run.tokensUsed)) {
      summary.recordedTokens += run.tokensUsed;
    }
  }

  return summary;
}
