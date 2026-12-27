import crypto from 'node:crypto';
import { executeRegisteredTool } from '@/lib/agent/tools/registry';
import { executeGatewayChat } from '@/lib/ai/gateway/execute';
import { redactPiiText } from '@/lib/agent/rag/piiGuard';
import {
  acquirePersistentLock,
  clearLocalPersistentState,
  consumePersistentJson,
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
const LOCK_TTL_SECONDS = 60;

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
  forceConfidential: boolean;
  expiresAt: string;
  checkpointNodeId: string;
  nextIndex: number;
  currentText: string;
  nodeLogs: WorkflowNodeLog[];
  totalTokensUsed: number;
  hadRecoverableError: boolean;
  lastErrorMessage: string;
  idempotencyKey?: string;
  status: 'awaiting_approval';
  createdAt: string;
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
      for (let i = 1; i <= iterations; i++) {
        acc = tpl
          ? tpl
              .replaceAll('{{prev}}', acc)
              .replaceAll('{{iteration}}', String(i))
              .replaceAll('{{chars}}', String(acc.length))
          : acc;
      }
      return {
        output: tpl ? acc : `[Loop ${iterations}x completed]\n${acc.slice(0, 1_500)}`,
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
      } else {
        args = {
          text: currentText.length >= 18 ? currentText : `${currentText} (workflow context text)`,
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
  resumeRunId?: string;
  approvalDecision?: 'approved' | 'rejected';
  dryRunNoLlm?: boolean;
  signal?: AbortSignal;
}): Promise<WorkflowRunResult> {
  const createdAt = new Date().toISOString();
  const dryRun = params.dryRunNoLlm !== false;
  const forceConfidential = Boolean(params.forceConfidential);
  const actorId = params.userId?.trim() || 'anonymous';
  const workspaceScope = params.workspaceId?.trim() || 'personal';
  const workflowHash = computeWorkflowGraphHash(params.workflow);
  const payloadHash = computeCanonicalPayloadHash(
    params.workflow,
    params.inputText,
    dryRun,
    forceConfidential
  );
  const scopedIdemKey = params.idempotencyKey
    ? buildIdempotencyKey(actorId, workspaceScope, params.idempotencyKey)
    : null;
  const scopedLockKey = params.idempotencyKey
    ? buildLockKey(actorId, workspaceScope, params.idempotencyKey)
    : null;
  let lockOwnerToken: string | null = null;
  let holdsLock = false;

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
      return { ...cachedRes.value.result, deduplicated: true };
    }
    if (scopedLockKey) {
      const token = crypto.randomUUID();
      const lock = await acquirePersistentLock(scopedLockKey, token, LOCK_TTL_SECONDS, {
        failClosedInProd: true,
      });
      if (!lock.ok) {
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
          finalOutput: 'Distributed execution lock unavailable.',
          nodeLogs: [],
          createdAt,
        };
      }
      if (!lock.acquired) {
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
          finalOutput: 'A workflow run with this idempotency key is already in progress.',
          nodeLogs: [],
          createdAt,
        };
      }
      holdsLock = true;
      lockOwnerToken = token;
    }
  }

  try {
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
    for (const edge of params.workflow.edges) {
      const list = incomingEdgesByTarget.get(edge.target) ?? [];
      list.push(edge);
      incomingEdgesByTarget.set(edge.target, list);
    }
    const skippedNodes = new Set<string>();
    const errorHandledSources = new Set<string>();
    for (const node of params.workflow.nodes) {
      if (node.type === 'error_handler') {
        const inc = incomingEdgesByTarget.get(node.id) ?? [];
        for (const e of inc) errorHandledSources.add(e.source);
      }
    }
    const hasGlobalFallbackHandler =
      params.workflow.nodes.some((n) => n.type === 'error_handler') &&
      errorHandledSources.size === 0;
    let runId: string = crypto.randomUUID();
    let nodeLogs: WorkflowNodeLog[] = [];
    let currentText = params.inputText;
    let totalTokensUsed = 0;
    let hadRecoverableError = false;
    let lastErrorMessage = '';
    let startIndex = 0;

    // F-03: Never accept a client-supplied approvalDecision without a valid persisted checkpoint.
    let effectiveConfidential = forceConfidential;
    if (params.approvalDecision && params.resumeRunId) {
      const ckptKey = buildCheckpointKey(actorId, workspaceScope, params.resumeRunId);
      const ckptRes = await consumePersistentJson<PersistedWorkflowCheckpoint>(ckptKey, {
        failClosedInProd: true,
      });
      if (!ckptRes.ok) {
        return {
          runId: params.resumeRunId,
          workflowId: params.workflow.id,
          workflowVersion: params.workflow.version,
          status: 'failed',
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
      const expired = ckpt ? Date.now() >= new Date(ckpt.expiresAt).getTime() : true;
      const isWorkspace = workspaceScope !== 'personal';
      const actorAllowed = isWorkspace ? true : ckpt?.userId === actorId;
      const selfApprovalBlocked = isWorkspace && ckpt?.userId === actorId;
      const graphMatches = ckpt?.workflowHash === workflowHash;
      if (
        !ckpt ||
        expired ||
        ckpt.status !== 'awaiting_approval' ||
        !actorAllowed ||
        selfApprovalBlocked ||
        !graphMatches ||
        ckpt.workspaceId !== workspaceScope ||
        ckpt.workflowId !== params.workflow.id
      ) {
        return {
          runId: params.resumeRunId,
          workflowId: params.workflow.id,
          workflowVersion: params.workflow.version,
          status: 'failed',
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
                : 'No matching pending approval checkpoint found for this run.',
          nodeLogs: [],
          createdAt,
        };
      }

      effectiveConfidential = Boolean(forceConfidential || ckpt.forceConfidential);
      runId = ckpt.runId;
      nodeLogs = [...ckpt.nodeLogs];
      currentText = ckpt.currentText;
      totalTokensUsed = ckpt.totalTokensUsed;
      hadRecoverableError = ckpt.hadRecoverableError;
      lastErrorMessage = ckpt.lastErrorMessage;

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
        return {
          runId,
          workflowId: params.workflow.id,
          workflowVersion: params.workflow.version,
          idempotencyKey: params.idempotencyKey ?? ckpt.idempotencyKey,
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
          idempotencyKey: params.idempotencyKey,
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
        const pendingCkpt: PersistedWorkflowCheckpoint = {
          runId,
          userId: actorId,
          workspaceId: workspaceScope,
          workflowId: params.workflow.id,
          workflowVersion: params.workflow.version,
          workflowHash,
          payloadHash,
          forceConfidential: effectiveConfidential,
          expiresAt: new Date(Date.now() + CHECKPOINT_TTL_SECONDS * 1000).toISOString(),
          checkpointNodeId: node.id,
          nextIndex: idx + 1,
          currentText,
          nodeLogs,
          totalTokensUsed,
          hadRecoverableError,
          lastErrorMessage,
          idempotencyKey: params.idempotencyKey,
          status: 'awaiting_approval',
          createdAt,
        };
        const saved = await writePersistentJson(
          buildCheckpointKey(actorId, workspaceScope, runId),
          pendingCkpt,
          CHECKPOINT_TTL_SECONDS,
          { failClosedInProd: true }
        );
        if (!saved.ok) {
          return {
            runId,
            workflowId: params.workflow.id,
            workflowVersion: params.workflow.version,
            idempotencyKey: params.idempotencyKey,
            status: 'failed',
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
        return {
          runId,
          workflowId: params.workflow.id,
          workflowVersion: params.workflow.version,
          idempotencyKey: params.idempotencyKey,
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
      }

      if (node.type === 'error_handler') {
        const recoveredText = hadRecoverableError
          ? `Recovered from node error (${lastErrorMessage}). Previous output retained.`
          : 'No upstream errors; passed through cleanly.';
        nodeLogs.push({
          nodeId: node.id,
          type: node.type,
          label: node.data.label,
          status: hadRecoverableError ? 'recovered' : 'skipped',
          attempts: 1,
          tokensUsed: 0,
          latencyMs: 0,
          outputPreview: recoveredText,
        });
        if (hadRecoverableError && !currentText) {
          currentText = recoveredText;
        }
        continue;
      }

      const maxRetries = Math.min(2, Math.max(0, node.data.retries ?? 0));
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
          forceConfidential: params.forceConfidential,
          signal: params.signal,
        });
        if (!outcome.failed) break;
        if (i < maxRetries) await sleep(baseBackoff * 2 ** i);
      }

      totalTokensUsed += outcome.tokensUsed;
      const latencyMs = Date.now() - started;

      if (outcome.failed) {
        hadRecoverableError = true;
        lastErrorMessage = outcome.error || 'Node execution failed.';
        nodeLogs.push({
          nodeId: node.id,
          type: node.type,
          label: node.data.label,
          status: 'failed',
          attempts,
          tokensUsed: outcome.tokensUsed,
          latencyMs,
          outputPreview: '',
          error: lastErrorMessage,
        });
        const nodeHasHandler = hasGlobalFallbackHandler || errorHandledSources.has(node.id);
        if (!nodeHasHandler) {
          const failedRes: WorkflowRunResult = {
            runId,
            workflowId: params.workflow.id,
            workflowVersion: params.workflow.version,
            idempotencyKey: params.idempotencyKey,
            status: 'failed',
            actualCostUsd: resolveActualCostUsd(),
            currency: 'USD',
            costStatus: resolveCostStatus(),
            totalTokensUsed,
            finalOutput: lastErrorMessage,
            nodeLogs,
            createdAt,
          };
          if (scopedIdemKey) await saveReceipt(scopedIdemKey, payloadHash, failedRes);
          return failedRes;
        }
        continue;
      }

      // Edge-aware conditional branching: mark opposite labeled branch edges as skipped.
      if (node.type === 'conditional') {
        try {
          const cond = JSON.parse(outcome.output) as { matched?: boolean };
          const branch = cond.matched ? 'true' : 'false';
          for (const edge of params.workflow.edges) {
            if (edge.source !== node.id || !edge.label) continue;
            const norm = edge.label.trim().toLowerCase();
            if ((norm === 'true' || norm === 'false') && norm !== branch) {
              skippedNodes.add(edge.target);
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
      idempotencyKey: params.idempotencyKey,
      status: 'completed',
      actualCostUsd: resolveActualCostUsd(),
      currency: 'USD',
      costStatus: resolveCostStatus(),
      totalTokensUsed,
      finalOutput: currentText,
      nodeLogs,
      createdAt,
    };
    if (scopedIdemKey) await saveReceipt(scopedIdemKey, payloadHash, finalRes);
    return finalRes;
  } finally {
    if (holdsLock && scopedLockKey && lockOwnerToken) {
      await releasePersistentLock(scopedLockKey, lockOwnerToken);
    }
  }
}
