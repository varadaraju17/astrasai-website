import crypto from 'node:crypto';
import { executeRegisteredTool } from '@/lib/agent/tools/registry';
import { executeGatewayChat } from '@/lib/ai/gateway/execute';
import { redactPiiText } from '@/lib/agent/rag/piiGuard';
import { validateWorkflowGraph } from '@/lib/workflows/validator';
import type {
  WorkflowDefinition,
  WorkflowNodeDef,
  WorkflowNodeLog,
  WorkflowRunResult,
} from '@/lib/workflows/types';

// Bounded in-memory idempotency cache (Redis-backed receipts can extend this for multi-instance runs).
const MAX_IDEMPOTENCY_ENTRIES = 100;
const idempotencyStore = new Map<string, WorkflowRunResult>();

export function clearWorkflowIdempotencyCache(): void {
  idempotencyStore.clear();
}

function sleep(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, Math.min(ms, 1_000)));
}

function saveReceipt(key: string, result: WorkflowRunResult): void {
  while (idempotencyStore.size >= MAX_IDEMPOTENCY_ENTRIES) {
    const oldest = idempotencyStore.keys().next().value;
    if (oldest === undefined) break;
    idempotencyStore.delete(oldest);
  }
  idempotencyStore.set(key, result);
}

async function runSingleNode(
  node: WorkflowNodeDef,
  currentText: string,
  opts: {
    requestId: string;
    userId?: string;
    dryRunNoLlm: boolean;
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
      return {
        output: `Bounded loop completed (${iterations} iteration(s)): ${currentText.slice(0, 400)}`,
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
      const args =
        toolId === 'search_supplied_text'
          ? {
              query: node.data.prompt || currentText.slice(0, 200) || 'summary',
              documentText: currentText || 'No document text provided.',
              topK: 4,
            }
          : {
              text:
                currentText.length >= 18 ? currentText : `${currentText} (workflow context text)`,
            };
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
  idempotencyKey?: string;
  approvalDecision?: 'approved' | 'rejected';
  dryRunNoLlm?: boolean;
  signal?: AbortSignal;
}): Promise<WorkflowRunResult> {
  const createdAt = new Date().toISOString();
  if (params.idempotencyKey && !params.approvalDecision) {
    const cached = idempotencyStore.get(params.idempotencyKey);
    if (cached) {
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
      actualCostUsd: 0,
      totalTokensUsed: 0,
      finalOutput: validation.errors.join(' '),
      nodeLogs: [],
      createdAt,
    };
  }

  const nodeById = new Map(params.workflow.nodes.map((n) => [n.id, n]));
  const hasErrorHandler = params.workflow.nodes.some((n) => n.type === 'error_handler');
  const nodeLogs: WorkflowNodeLog[] = [];
  let currentText = params.inputText;
  let totalTokensUsed = 0;
  let hadRecoverableError = false;
  let lastErrorMessage = '';

  for (const nodeId of validation.executionOrder) {
    const node = nodeById.get(nodeId)!;
    if (params.signal?.aborted) {
      return {
        runId: crypto.randomUUID(),
        workflowId: params.workflow.id,
        workflowVersion: params.workflow.version,
        idempotencyKey: params.idempotencyKey,
        status: 'cancelled',
        actualCostUsd: 0,
        totalTokensUsed,
        finalOutput: 'Workflow cancelled.',
        nodeLogs,
        createdAt,
      };
    }

    if (node.type === 'human_approval') {
      if (params.approvalDecision === 'rejected') {
        nodeLogs.push({
          nodeId: node.id,
          type: node.type,
          label: node.data.label,
          status: 'failed',
          attempts: 1,
          tokensUsed: 0,
          latencyMs: 0,
          outputPreview: 'Rejected by human reviewer.',
        });
        return {
          runId: crypto.randomUUID(),
          workflowId: params.workflow.id,
          workflowVersion: params.workflow.version,
          idempotencyKey: params.idempotencyKey,
          status: 'rejected',
          actualCostUsd: 0,
          totalTokensUsed,
          finalOutput: 'Workflow stopped at human approval gate.',
          nodeLogs,
          checkpointNodeId: node.id,
          createdAt,
        };
      }
      if (params.approvalDecision !== 'approved') {
        const msg = node.data.approvalMessage || 'Human approval required to continue workflow.';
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
          runId: crypto.randomUUID(),
          workflowId: params.workflow.id,
          workflowVersion: params.workflow.version,
          idempotencyKey: params.idempotencyKey,
          status: 'awaiting_approval',
          actualCostUsd: 0,
          totalTokensUsed,
          finalOutput: msg,
          nodeLogs,
          checkpointNodeId: node.id,
          createdAt,
        };
      }
      nodeLogs.push({
        nodeId: node.id,
        type: node.type,
        label: node.data.label,
        status: 'ok',
        attempts: 1,
        tokensUsed: 0,
        latencyMs: 0,
        outputPreview: 'Approved by reviewer.',
      });
      continue;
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
        dryRunNoLlm: params.dryRunNoLlm !== false,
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
      if (!hasErrorHandler) {
        const failedRes: WorkflowRunResult = {
          runId: crypto.randomUUID(),
          workflowId: params.workflow.id,
          workflowVersion: params.workflow.version,
          idempotencyKey: params.idempotencyKey,
          status: 'failed',
          actualCostUsd: 0,
          totalTokensUsed,
          finalOutput: lastErrorMessage,
          nodeLogs,
          createdAt,
        };
        if (params.idempotencyKey) saveReceipt(params.idempotencyKey, failedRes);
        return failedRes;
      }
      continue;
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
    runId: crypto.randomUUID(),
    workflowId: params.workflow.id,
    workflowVersion: params.workflow.version,
    idempotencyKey: params.idempotencyKey,
    status: 'completed',
    actualCostUsd: 0,
    totalTokensUsed,
    finalOutput: currentText,
    nodeLogs,
    createdAt,
  };
  if (params.idempotencyKey) saveReceipt(params.idempotencyKey, finalRes);
  return finalRes;
}
