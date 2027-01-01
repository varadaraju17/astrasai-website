import crypto from 'node:crypto';
import { executeRegisteredTool } from '@/lib/agent/tools/registry';
import { executeGatewayChat } from '@/lib/ai/gateway/execute';
import { redactPiiText } from '@/lib/agent/rag/piiGuard';
import {
  acquirePersistentLock,
  clearLocalPersistentState,
  deletePersistentJson,
  readPersistentJson,
  releasePersistentLock,
  writePersistentJson,
} from '@/lib/security/persistentState';
import { resolveActualCostUsd, resolveCostStatus } from '@/lib/security/providerBudget';
import { validateWorkflowGraph } from '@/lib/workflows/validator';
import type {
  WorkflowDefinition,
  WorkflowNodeDef,
  WorkflowNodeLog,
  WorkflowRunResult,
} from '@/lib/workflows/types';

const IDEMPOTENCY_TTL_SECONDS = 86_400;
const CHECKPOINT_TTL_SECONDS = 3_600;
const LOCK_TTL_SECONDS = 300;
const MAX_NODE_OUTPUT_CHARS = 32_000;

interface StoredIdempotencyReceipt {
  payloadHash: string;
  result: WorkflowRunResult;
}

interface PersistedWorkflowCheckpoint {
  runId: string;
  userId: string;
  workspaceId: string;
  workflowId: string;
  workflowVersion: number;
  workflowHash: string;
  payloadHash: string;
  dryRunNoLlm: boolean;
  forceConfidential: boolean;
  expiresAt: string;
  checkpointNodeId: string;
  nextIndex: number;
  currentText: string;
  nodeLogs: WorkflowNodeLog[];
  totalTokensUsed: number;
  recoverableErrors: Record<string, string>;
  skippedEdgeIds?: string[];
  skippedNodeIds?: string[];
  idempotencyKey?: string;
  status: 'awaiting_approval';
  createdAt: string;
  requiresCheckpointNodeId?: boolean;
  pendingResult?: WorkflowRunResult;
  resolution?: {
    decision: 'approved' | 'rejected';
    result: WorkflowRunResult;
  };
}

function hashKeySegment(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex').slice(0, 24);
}

function canonicalizeValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalizeValue);
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      out[key] = canonicalizeValue((value as Record<string, unknown>)[key]);
    }
    return out;
  }
  return value;
}

function computeWorkflowGraphHash(workflow: WorkflowDefinition): string {
  return crypto
    .createHash('sha256')
    .update(
      JSON.stringify(
        canonicalizeValue({
          id: workflow.id,
          v: workflow.version,
          nodes: workflow.nodes,
          edges: workflow.edges,
        })
      )
    )
    .digest('hex');
}

function computeCanonicalPayloadHash(
  workflow: WorkflowDefinition,
  inputText: string,
  dryRunNoLlm: boolean,
  forceConfidential: boolean
): string {
  return crypto
    .createHash('sha256')
    .update(
      JSON.stringify(
        canonicalizeValue({
          id: workflow.id,
          v: workflow.version,
          nodes: workflow.nodes,
          edges: workflow.edges,
          inputText,
          dryRunNoLlm,
          forceConfidential,
        })
      )
    )
    .digest('hex');
}

function buildIdempotencyKey(
  userId: string,
  workspaceId: string | undefined,
  idempotencyKey: string
): string {
  const ws = workspaceId?.trim() || 'personal';
  return `wf:idem:${hashKeySegment(userId)}:${hashKeySegment(ws)}:${hashKeySegment(idempotencyKey)}`;
}

/**
 * Workspace checkpoints are keyed by (workspaceId, runId) so a peer workspace
 * admin/owner can approve another member's pending run (F-03). Personal checkpoints
 * remain scoped by (userId, 'personal', runId).
 */
function buildCheckpointKey(
  userId: string,
  workspaceId: string | undefined,
  runId: string
): string {
  const ws = workspaceId?.trim() || 'personal';
  if (ws !== 'personal') {
    return `wf:ckpt:ws:${hashKeySegment(ws)}:${runId}`;
  }
  return `wf:ckpt:${hashKeySegment(userId)}:${hashKeySegment(ws)}:${runId}`;
}

export function clearWorkflowIdempotencyCache(): void {
  clearLocalPersistentState();
}

function sleep(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, Math.min(ms, 1_000)));
}

function buildLockKey(
  userId: string,
  workspaceId: string | undefined,
  idempotencyKey: string
): string {
  const ws = workspaceId?.trim() || 'personal';
  return `wf:lock:${hashKeySegment(userId)}:${hashKeySegment(ws)}:${hashKeySegment(idempotencyKey)}`;
}

async function saveReceipt(
  key: string,
  payloadHash: string,
  result: WorkflowRunResult
): Promise<boolean> {
  const entry: StoredIdempotencyReceipt = { payloadHash, result };
  const written = await writePersistentJson(key, entry, IDEMPOTENCY_TTL_SECONDS, {
    failClosedInProd: true,
  });
  if (!written.ok) {
    console.warn('[workflows] failed to persist idempotency receipt');
    return false;
  }
  return true;
}

async function runSingleNode(
  node: WorkflowNodeDef,
  currentText: string,
  opts: {
    requestId: string;
    userId?: string;
    dryRunNoLlm: boolean;
    forceConfidential?: boolean;
    signal?: AbortSignal;
  }
): Promise<{ output: string; tokensUsed: number; failed?: boolean; error?: string }> {
  switch (node.type) {
    case 'start':
    case 'user_input':
      return { output: currentText, tokensUsed: 0 };

    case 'transform': {
      const tpl = node.data.template?.trim() || '{{prev}}';
      const prevCount = tpl.split('{{prev}}').length - 1;
      const charsCount = tpl.split('{{chars}}').length - 1;
      const estimatedLen =
        tpl.length +
        prevCount * (currentText.length - '{{prev}}'.length) +
        charsCount * (String(currentText.length).length - '{{chars}}'.length);
      if (estimatedLen > MAX_NODE_OUTPUT_CHARS) {
        return {
          output: '',
          tokensUsed: 0,
          failed: true,
          error: `Transform output exceeds ${MAX_NODE_OUTPUT_CHARS} character safety limit.`,
        };
      }
      const out = tpl
        .replaceAll('{{prev}}', currentText)
        .replaceAll('{{chars}}', String(currentText.length));
      return { output: out, tokensUsed: 0 };
    }

    case 'json_parser': {
      try {
        const parsed = JSON.parse(currentText) as unknown;
        return { output: JSON.stringify(parsed, null, 2), tokensUsed: 0 };
      } catch {
        return {
          output: currentText,
          tokensUsed: 0,
          failed: true,
          error: 'Input is not valid JSON.',
        };
      }
    }

    case 'conditional': {
      const needle = (node.data.conditionContains || '').trim().toLowerCase();
      const matched = needle ? currentText.toLowerCase().includes(needle) : currentText.length > 0;
      return {
        output: JSON.stringify({
          condition: needle || 'non_empty',
          matched,
          excerpt: currentText.slice(0, 400),
        }),
        tokensUsed: 0,
      };
    }

    case 'loop': {
      const iterations = Math.min(5, Math.max(1, node.data.maxIterations ?? 1));
      const tpl = node.data.template?.trim();
      let acc = currentText;
      if (tpl) {
        const prevCount = tpl.split('{{prev}}').length - 1;
        const charsCount = tpl.split('{{chars}}').length - 1;
        const iterCount = tpl.split('{{iteration}}').length - 1;
        for (let i = 1; i <= iterations; i++) {
          const estimatedLen =
            tpl.length +
            prevCount * (acc.length - '{{prev}}'.length) +
            charsCount * (String(acc.length).length - '{{chars}}'.length) +
            iterCount * (String(i).length - '{{iteration}}'.length);
          if (estimatedLen > MAX_NODE_OUTPUT_CHARS) {
            return {
              output: '',
              tokensUsed: 0,
              failed: true,
              error: `Loop output exceeds ${MAX_NODE_OUTPUT_CHARS} character safety limit.`,
            };
          }
          acc = tpl
            .replaceAll('{{prev}}', acc)
            .replaceAll('{{iteration}}', String(i))
            .replaceAll('{{chars}}', String(acc.length));
        }
        return { output: acc, tokensUsed: 0 };
      }
      return {
        output: `[Loop ${iterations}x completed]\n${acc.slice(0, 1_500)}`,
        tokensUsed: 0,
      };
    }

    case 'delay': {
      await sleep(Math.min(500, Math.max(0, node.data.delayMs ?? 0)));
      return { output: currentText, tokensUsed: 0 };
    }

    case 'notification': {
      return {
        output: `[Draft notification — not sent automatically]\n${currentText.slice(0, 500)}`,
        tokensUsed: 0,
      };
    }

    case 'http_request': {
      // Safe-by-default: outbound arbitrary requests require explicit server allowlist in future phase.
      return {
        output: currentText,
        tokensUsed: 0,
        failed: true,
        error:
          'Outbound http_request node is blocked until an explicit origin allowlist is configured.',
      };
    }

    case 'mcp_tool':
    case 'knowledge_retrieval': {
      const toolId =
        node.type === 'knowledge_retrieval'
          ? 'search_supplied_text'
          : node.data.toolId || 'extract_claim_evidence';

      let args: Record<string, unknown>;
      if (toolId === 'search_supplied_text') {
        args = {
          query: node.data.prompt || currentText.slice(0, 200) || 'summary',
          documentText: currentText || 'No document text provided.',
          topK: 4,
        };
      } else if (toolId === 'audit_seo_html') {
        let parsed: { url?: string; html?: string } | null = null;
        try {
          parsed = JSON.parse(currentText) as { url?: string; html?: string };
        } catch {
          parsed = null;
        }
        const url = node.data.url?.trim() || parsed?.url?.trim() || '';
        const html = parsed?.html || (currentText.includes('<') ? currentText : '');
        if (!url || !html) {
          return {
            output: '',
            tokensUsed: 0,
            failed: true,
            error:
              'audit_seo_html requires a valid URL (node.data.url or JSON {url, html}) and HTML input.',
          };
        }
        args = { url, html };
      } else if (toolId === 'audit_invoice_csv') {
        if (!currentText.includes(',') && !currentText.includes('\n')) {
          return {
            output: '',
            tokensUsed: 0,
            failed: true,
            error: 'audit_invoice_csv requires CSV text input.',
          };
        }
        args = { csvText: currentText, defaultCurrency: 'INR' };
      } else if (toolId === 'extract_claim_evidence') {
        args = {
          text: currentText.length >= 18 ? currentText : `${currentText} (workflow context text)`,
        };
      } else {
        return {
          output: '',
          tokensUsed: 0,
          failed: true,
          error: `Unknown MCP tool: ${toolId.slice(0, 60)}.`,
        };
      }

      const res = await executeRegisteredTool(toolId, args, {
        requestId: opts.requestId,
        userId: opts.userId,
        signal: opts.signal,
      });
      if (!res.ok) {
        return { output: '', tokensUsed: 0, failed: true, error: res.error || 'Tool call failed.' };
      }
      return { output: JSON.stringify(res.data).slice(0, 2_000), tokensUsed: res.tokensUsed };
    }

    case 'ai_model':
    case 'agent': {
      if (opts.dryRunNoLlm) {
        return {
          output: `[Dry-run 0-token preview for ${node.type} (${node.data.tier ?? 'low'})]: ${currentText.slice(0, 300)}`,
          tokensUsed: 0,
        };
      }
      const safePrompt = redactPiiText(
        `${node.data.prompt || 'Process the input concisely.'}\n\nInput:\n${currentText.slice(0, 2_500)}`
      ).redactedText;
      const res = await executeGatewayChat({
        prompt: safePrompt,
        tier: node.data.tier ?? 'low',
        maxTokens: 512,
        isConfidential: Boolean(node.data.isConfidential || opts.forceConfidential),
        requestId: opts.requestId,
        signal: opts.signal,
      });
      if (!res.ok) {
        return { output: '', tokensUsed: 0, failed: true, error: res.error || 'LLM call failed.' };
      }
      return { output: res.text, tokensUsed: res.totalTokens };
    }

    case 'error_handler':
    case 'output':
    case 'human_approval':
      return { output: currentText, tokensUsed: 0 };
  }
}

/**
 * Deterministic DAG Workflow Executor with:
 * - Topological dependency resolution (Kahn's validator)
 * - Idempotency deduplication
 * - Bounded retries + exponential backoff
 * - Human-approval checkpointing & error-handler recovery
 * - Strict ₹0 free-only enforcement
 */
export async function executeWorkflow(params: {
  workflow: WorkflowDefinition;
  inputText: string;
  requestId: string;
  userId?: string;
  workspaceId?: string;
  forceConfidential?: boolean;
  idempotencyKey?: string;
  preferredRunId?: string;
  resumeRunId?: string;
  approvalDecision?: 'approved' | 'rejected';
  expectedCheckpointNodeId?: string;
  dryRunNoLlm?: boolean;
  signal?: AbortSignal;
}): Promise<WorkflowRunResult> {
  const createdAt = new Date().toISOString();
  const dryRun = params.dryRunNoLlm !== false;
  const forceConfidential = Boolean(params.forceConfidential);
  const actorId = params.userId?.trim() || 'anonymous';
  const workspaceScope = params.workspaceId?.trim() || 'personal';
  const workflowHash = computeWorkflowGraphHash(params.workflow);
  let payloadHash = computeCanonicalPayloadHash(
    params.workflow,
    params.inputText,
    dryRun,
    forceConfidential
  );
  let scopedIdemKey = params.idempotencyKey
    ? buildIdempotencyKey(actorId, workspaceScope, params.idempotencyKey)
    : null;
  const resumeKey =
    params.approvalDecision && params.resumeRunId
      ? buildCheckpointKey(actorId, workspaceScope, params.resumeRunId)
      : null;
  const scopedLockKey = resumeKey
    ? `${resumeKey}:lock`
    : params.idempotencyKey && !params.resumeRunId
      ? buildLockKey(actorId, workspaceScope, params.idempotencyKey)
      : null;
  let originalActorId = actorId;
  let idempotencyKey = params.idempotencyKey;
  let lockOwnerToken: string | null = null;
  let checkpoint: PersistedWorkflowCheckpoint | null = null;

  async function settle(result: WorkflowRunResult): Promise<WorkflowRunResult> {
    if (resumeKey && checkpoint && params.approvalDecision && !checkpoint.resolution) {
      const saved = await writePersistentJson(
        resumeKey,
        { ...checkpoint, resolution: { decision: params.approvalDecision, result } },
        CHECKPOINT_TTL_SECONDS,
        { failClosedInProd: true }
      );
      if (!saved.ok) {
        return {
          ...result,
          status: 'failed',
          failureReason: 'unavailable',
          finalOutput: 'Unable to persist approval outcome. Retry the decision.',
        };
      }
    }
    if (scopedIdemKey && !(await saveReceipt(scopedIdemKey, payloadHash, result))) {
      return {
        ...result,
        status: 'failed',
        failureReason: 'unavailable',
        finalOutput: 'Unable to persist idempotency receipt.',
      };
    }
    return result;
  }

  try {
    if (scopedLockKey) {
      const token = crypto.randomUUID();
      const lock = await acquirePersistentLock(scopedLockKey, token, LOCK_TTL_SECONDS, {
        failClosedInProd: true,
      });
      if (!lock.ok) {
        return {
          runId: params.resumeRunId ?? crypto.randomUUID(),
          workflowId: params.workflow.id,
          workflowVersion: params.workflow.version,
          idempotencyKey: params.idempotencyKey,
          status: 'failed',
          failureReason: 'unavailable',
          actualCostUsd: resolveActualCostUsd(),
          currency: 'USD',
          costStatus: resolveCostStatus(),
          totalTokensUsed: 0,
          finalOutput: 'Distributed execution lock unavailable.',
          nodeLogs: [],
          createdAt,
        };
      }
      if (!lock.acquired) {
        return {
          runId: params.resumeRunId ?? crypto.randomUUID(),
          workflowId: params.workflow.id,
          workflowVersion: params.workflow.version,
          idempotencyKey: params.idempotencyKey,
          status: 'failed',
          conflict: true,
          failureReason: 'conflict',
          actualCostUsd: resolveActualCostUsd(),
          currency: 'USD',
          costStatus: resolveCostStatus(),
          totalTokensUsed: 0,
          finalOutput: 'A workflow run with this idempotency key is already in progress.',
          nodeLogs: [],
          createdAt,
        };
      }
      lockOwnerToken = token;
    }
    if (scopedIdemKey && !params.approvalDecision && !params.resumeRunId) {
      const cachedRes = await readPersistentJson<StoredIdempotencyReceipt>(scopedIdemKey, {
        failClosedInProd: true,
      });
      if (!cachedRes.ok) {
        return {
          runId: crypto.randomUUID(),
          workflowId: params.workflow.id,
          workflowVersion: params.workflow.version,
          idempotencyKey: params.idempotencyKey,
          status: 'failed',
          actualCostUsd: resolveActualCostUsd(),
          currency: 'USD',
          costStatus: resolveCostStatus(),
          totalTokensUsed: 0,
          finalOutput:
            'Idempotency receipt store is temporarily unavailable. Retry once distributed Redis is reachable.',
          nodeLogs: [],
          createdAt,
        };
      }
      if (cachedRes.value) {
        if (cachedRes.value.payloadHash !== payloadHash) {
          return {
            runId: crypto.randomUUID(),
            workflowId: params.workflow.id,
            workflowVersion: params.workflow.version,
            idempotencyKey: params.idempotencyKey,
            status: 'failed',
            conflict: true,
            actualCostUsd: resolveActualCostUsd(),
            currency: 'USD',
            costStatus: resolveCostStatus(),
            totalTokensUsed: 0,
            finalOutput: 'Idempotency key was already used with a different request payload.',
            nodeLogs: [],
            createdAt,
          };
        }
        const cached = cachedRes.value.result;
        if (cached.status === 'awaiting_approval') {
          const checkpointKey = buildCheckpointKey(actorId, workspaceScope, cached.runId);
          const latest = await readPersistentJson<PersistedWorkflowCheckpoint>(checkpointKey, {
            failClosedInProd: true,
          });
          if (latest.ok && latest.value?.payloadHash === payloadHash) {
            const result = latest.value.resolution?.result ?? latest.value.pendingResult;
            if (result) return { ...result, deduplicated: true };
          }
        }
        return { ...cached, deduplicated: true };
      }
    }

    const validation = validateWorkflowGraph(params.workflow);
    if (!validation.valid) {
      return {
        runId: crypto.randomUUID(),
        workflowId: params.workflow.id,
        workflowVersion: params.workflow.version,
        status: 'failed',
        actualCostUsd: resolveActualCostUsd(),
        currency: 'USD',
        costStatus: resolveCostStatus(),
        totalTokensUsed: 0,
        finalOutput: validation.errors.join(' '),
        nodeLogs: [],
        createdAt,
      };
    }

    const nodeById = new Map(params.workflow.nodes.map((n) => [n.id, n]));
    const incomingEdgesByTarget = new Map<string, typeof params.workflow.edges>();
    const outgoingEdgesBySource = new Map<string, typeof params.workflow.edges>();
    for (const edge of params.workflow.edges) {
      const incList = incomingEdgesByTarget.get(edge.target) ?? [];
      incList.push(edge);
      incomingEdgesByTarget.set(edge.target, incList);
      const outList = outgoingEdgesBySource.get(edge.source) ?? [];
      outList.push(edge);
      outgoingEdgesBySource.set(edge.source, outList);
    }
    const skippedEdges = new Set<string>();
    const skippedNodes = new Set<string>();
    const errorHandledSources = new Set<string>();
    for (const node of params.workflow.nodes) {
      if (node.type === 'error_handler') {
        const inc = incomingEdgesByTarget.get(node.id) ?? [];
        for (const e of inc) errorHandledSources.add(e.source);
      }
    }
    const isUuid =
      typeof params.preferredRunId === 'string' &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(params.preferredRunId);
    let runId: string =
      isUuid && !params.resumeRunId ? params.preferredRunId! : crypto.randomUUID();
    let nodeLogs: WorkflowNodeLog[] = [];
    let currentText = params.inputText;
    let totalTokensUsed = 0;
    const recoverableErrorsByNode = new Map<string, string>();
    let startIndex = 0;

    // F-03: Never accept a client-supplied approvalDecision without a valid persisted checkpoint.
    let effectiveConfidential = forceConfidential;
    if (resumeKey && params.approvalDecision && params.resumeRunId) {
      const ckptKey = resumeKey;
      const consumedKey = `${ckptKey}:consumed`;
      const ckptRes = await readPersistentJson<PersistedWorkflowCheckpoint>(ckptKey, {
        failClosedInProd: true,
      });
      if (!ckptRes.ok) {
        return {
          runId: params.resumeRunId,
          workflowId: params.workflow.id,
          workflowVersion: params.workflow.version,
          status: 'failed',
          failureReason: 'unavailable',
          actualCostUsd: resolveActualCostUsd(),
          currency: 'USD',
          costStatus: resolveCostStatus(),
          totalTokensUsed: 0,
          finalOutput: 'Approval checkpoint store is temporarily unavailable.',
          nodeLogs: [],
          createdAt,
        };
      }
      const ckpt = ckptRes.value;
      if (!ckpt) {
        const marker = await readPersistentJson<{ consumedAt: string }>(consumedKey, {
          failClosedInProd: true,
        });
        const alreadyConsumed = marker.ok && Boolean(marker.value);
        return {
          runId: params.resumeRunId,
          workflowId: params.workflow.id,
          workflowVersion: params.workflow.version,
          status: 'failed',
          conflict: alreadyConsumed,
          failureReason: alreadyConsumed ? 'conflict' : 'not_found',
          actualCostUsd: resolveActualCostUsd(),
          currency: 'USD',
          costStatus: resolveCostStatus(),
          totalTokensUsed: 0,
          finalOutput: alreadyConsumed
            ? 'Approval checkpoint has expired or was already consumed.'
            : 'No matching pending approval checkpoint found for this run.',
          nodeLogs: [],
          createdAt,
        };
      }
      const expired = Date.now() >= new Date(ckpt.expiresAt).getTime();
      const isWorkspace = workspaceScope !== 'personal';
      const actorAllowed = isWorkspace ? true : ckpt.userId === actorId;
      const selfApprovalBlocked = isWorkspace && ckpt.userId === actorId;
      const graphMatches = ckpt.workflowHash === workflowHash;
      const missingBranchState =
        params.approvalDecision === 'approved' &&
        (!ckpt.skippedEdgeIds || !ckpt.skippedNodeIds) &&
        ckpt.nodeLogs.some((log) => log.type === 'conditional' && log.status === 'ok');
      const dryRunMatches = typeof ckpt.dryRunNoLlm === 'boolean' && ckpt.dryRunNoLlm === dryRun;
      if (
        ckpt.workspaceId !== workspaceScope ||
        !actorAllowed ||
        ckpt.workflowId !== params.workflow.id
      ) {
        return {
          runId: params.resumeRunId,
          workflowId: params.workflow.id,
          workflowVersion: params.workflow.version,
          status: 'failed',
          failureReason: 'not_found',
          actualCostUsd: resolveActualCostUsd(),
          currency: 'USD',
          costStatus: resolveCostStatus(),
          totalTokensUsed: 0,
          finalOutput: 'No matching pending approval checkpoint found for this run.',
          nodeLogs: [],
          createdAt,
        };
      }
      if (
        expired ||
        ckpt.status !== 'awaiting_approval' ||
        selfApprovalBlocked ||
        !graphMatches ||
        !dryRunMatches ||
        missingBranchState ||
        ((ckpt.requiresCheckpointNodeId || params.expectedCheckpointNodeId !== undefined) &&
          params.expectedCheckpointNodeId !== ckpt.checkpointNodeId) ||
        (ckpt.resolution !== undefined &&
          (params.expectedCheckpointNodeId === undefined ||
            ckpt.resolution.decision !== params.approvalDecision))
      ) {
        return {
          runId: params.resumeRunId,
          workflowId: params.workflow.id,
          workflowVersion: params.workflow.version,
          status: 'failed',
          conflict: true,
          failureReason: 'conflict',
          actualCostUsd: resolveActualCostUsd(),
          currency: 'USD',
          costStatus: resolveCostStatus(),
          totalTokensUsed: 0,
          finalOutput: expired
            ? 'Approval checkpoint has expired or was already consumed.'
            : selfApprovalBlocked
              ? 'Separation of duties: workspace run creator cannot self-approve.'
              : !graphMatches
                ? 'Workflow definition changed since approval checkpoint was issued.'
                : (ckpt.requiresCheckpointNodeId ||
                      params.expectedCheckpointNodeId !== undefined) &&
                    params.expectedCheckpointNodeId !== ckpt.checkpointNodeId
                  ? 'The pending approval gate changed. Refresh the run before deciding.'
                  : !dryRunMatches
                    ? 'Execution mode (dryRunNoLlm) changed since approval checkpoint was issued.'
                    : missingBranchState
                      ? 'Approval checkpoint is missing branch state. Restart the workflow.'
                      : 'Approval checkpoint is no longer awaiting approval.',
          nodeLogs: [],
          createdAt,
        };
      }

      checkpoint = ckpt;
      effectiveConfidential = Boolean(forceConfidential || ckpt.forceConfidential);
      runId = ckpt.runId;
      originalActorId = ckpt.userId;
      idempotencyKey = ckpt.idempotencyKey;
      payloadHash = ckpt.payloadHash;
      scopedIdemKey = idempotencyKey
        ? buildIdempotencyKey(originalActorId, workspaceScope, idempotencyKey)
        : null;
      if (ckpt.resolution) {
        return await settle({ ...ckpt.resolution.result, deduplicated: true });
      }
      for (const edgeId of ckpt.skippedEdgeIds ?? []) skippedEdges.add(edgeId);
      for (const nodeId of ckpt.skippedNodeIds ?? []) skippedNodes.add(nodeId);
      nodeLogs = [...ckpt.nodeLogs];
      currentText = ckpt.currentText;
      totalTokensUsed = ckpt.totalTokensUsed;
      if (ckpt.recoverableErrors) {
        for (const [k, v] of Object.entries(ckpt.recoverableErrors)) {
          recoverableErrorsByNode.set(k, v);
        }
      }

      const gateNode = nodeById.get(ckpt.checkpointNodeId);
      if (params.approvalDecision === 'rejected') {
        if (gateNode) {
          nodeLogs.push({
            nodeId: gateNode.id,
            type: gateNode.type,
            label: gateNode.data.label,
            status: 'failed',
            attempts: 1,
            tokensUsed: 0,
            latencyMs: 0,
            outputPreview: 'Rejected by human reviewer.',
          });
        }
        const rejected: WorkflowRunResult = {
          runId,
          workflowId: params.workflow.id,
          workflowVersion: params.workflow.version,
          idempotencyKey,
          status: 'rejected',
          actualCostUsd: resolveActualCostUsd(),
          currency: 'USD',
          costStatus: resolveCostStatus(),
          totalTokensUsed,
          finalOutput: 'Workflow stopped at human approval gate.',
          nodeLogs,
          checkpointNodeId: ckpt.checkpointNodeId,
          createdAt,
        };
        return await settle(rejected);
      }

      if (gateNode) {
        nodeLogs.push({
          nodeId: gateNode.id,
          type: gateNode.type,
          label: gateNode.data.label,
          status: 'ok',
          attempts: 1,
          tokensUsed: 0,
          latencyMs: 0,
          outputPreview: 'Approved from persisted checkpoint.',
        });
      }
      startIndex = ckpt.nextIndex;
    }

    for (let idx = startIndex; idx < validation.executionOrder.length; idx++) {
      const nodeId = validation.executionOrder[idx];
      const node = nodeById.get(nodeId)!;
      if (skippedNodes.has(nodeId)) {
        nodeLogs.push({
          nodeId: node.id,
          type: node.type,
          label: node.data.label,
          status: 'skipped',
          attempts: 0,
          tokensUsed: 0,
          latencyMs: 0,
          outputPreview: 'Skipped due to conditional branch.',
        });
        continue;
      }
      if (params.signal?.aborted) {
        return {
          runId,
          workflowId: params.workflow.id,
          workflowVersion: params.workflow.version,
          idempotencyKey,
          status: 'cancelled',
          actualCostUsd: resolveActualCostUsd(),
          currency: 'USD',
          costStatus: resolveCostStatus(),
          totalTokensUsed,
          finalOutput: 'Workflow cancelled.',
          nodeLogs,
          createdAt,
        };
      }

      if (node.type === 'human_approval') {
        const msg = node.data.approvalMessage || 'Human approval required to continue workflow.';
        const pendingCkptKey = buildCheckpointKey(originalActorId, workspaceScope, runId);
        const pendingCkpt: PersistedWorkflowCheckpoint = {
          runId,
          userId: originalActorId,
          workspaceId: workspaceScope,
          workflowId: params.workflow.id,
          workflowVersion: params.workflow.version,
          workflowHash,
          payloadHash,
          dryRunNoLlm: dryRun,
          forceConfidential: effectiveConfidential,
          expiresAt: new Date(Date.now() + CHECKPOINT_TTL_SECONDS * 1000).toISOString(),
          checkpointNodeId: node.id,
          requiresCheckpointNodeId: Boolean(resumeKey),
          nextIndex: idx + 1,
          currentText,
          nodeLogs,
          totalTokensUsed,
          recoverableErrors: Object.fromEntries(recoverableErrorsByNode.entries()),
          skippedEdgeIds: [...skippedEdges],
          skippedNodeIds: [...skippedNodes],
          idempotencyKey,
          status: 'awaiting_approval',
          createdAt,
        };
        const pausedNodeLogs = [...nodeLogs];
        nodeLogs.push({
          nodeId: node.id,
          type: node.type,
          label: node.data.label,
          status: 'awaiting_approval',
          attempts: 1,
          tokensUsed: 0,
          latencyMs: 0,
          outputPreview: msg,
        });
        const pendingRes: WorkflowRunResult = {
          runId,
          workflowId: params.workflow.id,
          workflowVersion: params.workflow.version,
          idempotencyKey,
          status: 'awaiting_approval',
          actualCostUsd: resolveActualCostUsd(),
          currency: 'USD',
          costStatus: resolveCostStatus(),
          totalTokensUsed,
          finalOutput: msg,
          nodeLogs,
          checkpointNodeId: node.id,
          createdAt,
        };
        const saved = await writePersistentJson(
          pendingCkptKey,
          { ...pendingCkpt, nodeLogs: pausedNodeLogs, pendingResult: pendingRes },
          CHECKPOINT_TTL_SECONDS,
          { failClosedInProd: true }
        );
        if (!saved.ok) {
          return {
            runId,
            workflowId: params.workflow.id,
            workflowVersion: params.workflow.version,
            idempotencyKey,
            status: 'failed',
            failureReason: 'unavailable',
            actualCostUsd: resolveActualCostUsd(),
            currency: 'USD',
            costStatus: resolveCostStatus(),
            totalTokensUsed,
            finalOutput:
              'Unable to persist approval checkpoint. Configure distributed Redis before using human-approval gates.',
            nodeLogs,
            checkpointNodeId: node.id,
            createdAt,
          };
        }
        if (scopedIdemKey && !(await saveReceipt(scopedIdemKey, payloadHash, pendingRes))) {
          if (!resumeKey) await deletePersistentJson(pendingCkptKey);
          return {
            runId,
            workflowId: params.workflow.id,
            workflowVersion: params.workflow.version,
            idempotencyKey,
            status: 'failed',
            failureReason: 'unavailable',
            actualCostUsd: resolveActualCostUsd(),
            currency: 'USD',
            costStatus: resolveCostStatus(),
            totalTokensUsed,
            finalOutput: 'Unable to persist idempotency receipt for awaiting approval run.',
            nodeLogs,
            checkpointNodeId: node.id,
            createdAt,
          };
        }
        return pendingRes;
      }

      if (node.type === 'error_handler') {
        const inc = incomingEdgesByTarget.get(node.id) ?? [];
        const matchedErrors = inc
          .map((e) => recoverableErrorsByNode.get(e.source))
          .filter((msg): msg is string => Boolean(msg));
        const hasUpstreamError = matchedErrors.length > 0;
        const recoveredText = hasUpstreamError
          ? `Recovered from node error (${matchedErrors[matchedErrors.length - 1]}). Previous output retained.`
          : 'No upstream errors; passed through cleanly.';
        nodeLogs.push({
          nodeId: node.id,
          type: node.type,
          label: node.data.label,
          status: hasUpstreamError ? 'recovered' : 'skipped',
          attempts: 1,
          tokensUsed: 0,
          latencyMs: 0,
          outputPreview: recoveredText,
        });
        if (hasUpstreamError && !currentText) {
          currentText = recoveredText;
        }
        continue;
      }

      const maxRetries =
        node.type === 'ai_model' ? 0 : Math.min(2, Math.max(0, node.data.retries ?? 0));
      const baseBackoff = Math.min(300, Math.max(0, node.data.backoffMs ?? 50));
      const started = Date.now();
      let attempts = 0;
      let outcome: Awaited<ReturnType<typeof runSingleNode>> = {
        output: '',
        tokensUsed: 0,
        failed: true,
        error: 'Unknown error',
      };

      for (let i = 0; i <= maxRetries; i++) {
        attempts += 1;
        outcome = await runSingleNode(node, currentText, {
          requestId: params.requestId,
          userId: params.userId,
          dryRunNoLlm: dryRun,
          forceConfidential: effectiveConfidential,
          signal: params.signal,
        });
        if (!outcome.failed) break;
        if (i < maxRetries) {
          const expDelay = baseBackoff * 2 ** i;
          await sleep(Math.round(expDelay * (0.5 + Math.random() * 0.5)));
        }
      }

      totalTokensUsed += outcome.tokensUsed;
      const latencyMs = Date.now() - started;

      if (outcome.failed) {
        const errMessage = outcome.error || 'Node execution failed.';
        recoverableErrorsByNode.set(node.id, errMessage);
        nodeLogs.push({
          nodeId: node.id,
          type: node.type,
          label: node.data.label,
          status: 'failed',
          attempts,
          tokensUsed: outcome.tokensUsed,
          latencyMs,
          outputPreview: '',
          error: errMessage,
        });
        const nodeHasHandler = errorHandledSources.has(node.id);
        if (!nodeHasHandler) {
          const failedRes: WorkflowRunResult = {
            runId,
            workflowId: params.workflow.id,
            workflowVersion: params.workflow.version,
            idempotencyKey,
            status: 'failed',
            actualCostUsd: resolveActualCostUsd(),
            currency: 'USD',
            costStatus: resolveCostStatus(),
            totalTokensUsed,
            finalOutput: errMessage,
            nodeLogs,
            createdAt,
          };
          return await settle(failedRes);
        }
        continue;
      }

      // Edge-aware conditional branching: transitively skip unreachable branch nodes via BFS.
      if (node.type === 'conditional') {
        try {
          const cond = JSON.parse(outcome.output) as { matched?: boolean };
          const branch = cond.matched ? 'true' : 'false';
          const bfsQueue: string[] = [];
          const allIncomingSkipped = (targetId: string): boolean => {
            const inc = incomingEdgesByTarget.get(targetId) ?? [];
            return (
              inc.length > 0 &&
              inc.every((e) => skippedEdges.has(e.id) || skippedNodes.has(e.source))
            );
          };
          for (const edge of outgoingEdgesBySource.get(node.id) ?? []) {
            if (!edge.label) continue;
            const norm = edge.label.trim().toLowerCase();
            if ((norm === 'true' || norm === 'false') && norm !== branch) {
              skippedEdges.add(edge.id);
              if (!skippedNodes.has(edge.target) && allIncomingSkipped(edge.target)) {
                skippedNodes.add(edge.target);
                bfsQueue.push(edge.target);
              }
            }
          }
          while (bfsQueue.length > 0) {
            const cur = bfsQueue.shift()!;
            for (const edge of outgoingEdgesBySource.get(cur) ?? []) {
              skippedEdges.add(edge.id);
              if (!skippedNodes.has(edge.target) && allIncomingSkipped(edge.target)) {
                skippedNodes.add(edge.target);
                bfsQueue.push(edge.target);
              }
            }
          }
        } catch {
          // Non-JSON conditional output falls through safely.
        }
      }

      currentText = outcome.output;
      nodeLogs.push({
        nodeId: node.id,
        type: node.type,
        label: node.data.label,
        status: 'ok',
        attempts,
        tokensUsed: outcome.tokensUsed,
        latencyMs,
        outputPreview: currentText.slice(0, 220),
      });
    }

    const finalRes: WorkflowRunResult = {
      runId,
      workflowId: params.workflow.id,
      workflowVersion: params.workflow.version,
      idempotencyKey,
      status: 'completed',
      actualCostUsd: resolveActualCostUsd(),
      currency: 'USD',
      costStatus: resolveCostStatus(),
      totalTokensUsed,
      finalOutput: currentText,
      nodeLogs,
      createdAt,
    };
    return await settle(finalRes);
  } finally {
    if (scopedLockKey && lockOwnerToken) {
      await releasePersistentLock(scopedLockKey, lockOwnerToken);
    }
  }
}
