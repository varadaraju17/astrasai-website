import { executeRegisteredTool, getRegisteredTool } from '@/lib/agent/tools/registry';
import type { ToolExecutionContext } from '@/lib/agent/tools/types';

export interface ReactStepDecision {
  thought: string;
  action?: {
    toolId: string;
    input: unknown;
  };
  handoffTo?: {
    agentName: string;
    reason: string;
  };
  finalAnswer?: string;
  reflectionNote?: string;
  tokensUsed?: number;
}

export interface ReactTraceEntry {
  step: number;
  phase:
    'thought' | 'tool_call' | 'observation' | 'reflection' | 'handoff' | 'approval_gate' | 'final';
  summary: string;
  toolId?: string;
  tokensUsed: number;
}

export interface ReactLoopResult {
  status:
    'completed' | 'awaiting_approval' | 'budget_exhausted' | 'max_steps_reached' | 'cancelled';
  answer: string;
  stepsUsed: number;
  handoffsUsed: number;
  tokensUsed: number;
  pendingToolId?: string;
  trace: ReactTraceEntry[];
}

const MAX_ALLOWED_STEPS = 6;
const MAX_ALLOWED_HANDOFFS = 2;

/**
 * Bounded ReAct + Reflection + Agent Teams handoff loop.
 * Enforces server-side tool allowlist and `requiresApproval` at the actual
 * tool execution boundary (never trusting text-based intent heuristics).
 */
export async function runBoundedReactLoop(params: {
  goal: string;
  allowedTools: readonly string[];
  maxSteps?: number;
  tokenBudget?: number;
  approvedToolIds?: readonly string[];
  ctx: ToolExecutionContext;
  decideStep: (state: {
    step: number;
    goal: string;
    observations: string[];
    handoffsUsed: number;
  }) => Promise<ReactStepDecision>;
}): Promise<ReactLoopResult> {
  const stepCap = Math.min(MAX_ALLOWED_STEPS, Math.max(1, params.maxSteps ?? 4));
  const tokenBudget = Math.min(6_000, Math.max(256, params.tokenBudget ?? 2_500));
  const observations: string[] = [];
  const trace: ReactTraceEntry[] = [];
  let tokensUsed = 0;
  let handoffsUsed = 0;

  for (let step = 1; step <= stepCap; step++) {
    if (params.ctx.signal?.aborted) {
      return {
        status: 'cancelled',
        answer: 'Execution cancelled by caller.',
        stepsUsed: step - 1,
        handoffsUsed,
        tokensUsed,
        trace,
      };
    }

    if (tokensUsed >= tokenBudget) {
      return {
        status: 'budget_exhausted',
        answer: observations.slice(-1)[0] ?? 'Token budget exhausted before completion.',
        stepsUsed: step - 1,
        handoffsUsed,
        tokensUsed,
        trace,
      };
    }

    const decision = await params.decideStep({
      step,
      goal: params.goal,
      observations: observations.slice(),
      handoffsUsed,
    });
    const stepTokens = Math.max(0, decision.tokensUsed ?? 0);
    tokensUsed += stepTokens;

    trace.push({
      step,
      phase: 'thought',
      summary: decision.thought.slice(0, 240),
      tokensUsed: stepTokens,
    });

    if (decision.reflectionNote) {
      trace.push({
        step,
        phase: 'reflection',
        summary: decision.reflectionNote.slice(0, 240),
        tokensUsed: 0,
      });
    }

    if (decision.finalAnswer) {
      trace.push({
        step,
        phase: 'final',
        summary: 'Produced final grounded response.',
        tokensUsed: 0,
      });
      return {
        status: 'completed',
        answer: decision.finalAnswer,
        stepsUsed: step,
        handoffsUsed,
        tokensUsed,
        trace,
      };
    }

    if (decision.handoffTo) {
      if (handoffsUsed >= MAX_ALLOWED_HANDOFFS) {
        trace.push({
          step,
          phase: 'handoff',
          summary: `Handoff cap (${MAX_ALLOWED_HANDOFFS}) reached; continuing locally.`,
          tokensUsed: 0,
        });
      } else {
        handoffsUsed += 1;
        observations.push(
          `Handoff -> ${decision.handoffTo.agentName}: ${decision.handoffTo.reason}`
        );
        trace.push({
          step,
          phase: 'handoff',
          summary: `Handed off to ${decision.handoffTo.agentName}`,
          tokensUsed: 0,
        });
        continue;
      }
    }

    if (decision.action) {
      const { toolId, input } = decision.action;
      const toolDef = getRegisteredTool(toolId);
      const isApproved = Boolean(params.approvedToolIds?.includes(toolId));

      if (!params.allowedTools.includes(toolId)) {
        observations.push(`Blocked tool ${toolId}: not in agent allowlist.`);
        trace.push({
          step,
          phase: 'observation',
          toolId,
          summary: `Blocked ${toolId} (not allowlisted).`,
          tokensUsed: 0,
        });
        continue;
      }

      if (toolDef?.requiresApproval && !isApproved) {
        trace.push({
          step,
          phase: 'approval_gate',
          toolId,
          summary: `Paused for human approval before calling ${toolId}.`,
          tokensUsed: 0,
        });
        return {
          status: 'awaiting_approval',
          answer: `Awaiting human approval to execute tool "${toolDef.title}".`,
          stepsUsed: step,
          handoffsUsed,
          tokensUsed,
          pendingToolId: toolId,
          trace,
        };
      }

      trace.push({
        step,
        phase: 'tool_call',
        toolId,
        summary: `Calling ${toolId}`,
        tokensUsed: 0,
      });

      const toolResult = await executeRegisteredTool(toolId, input, params.ctx, {
        approved: isApproved,
        allowlist: params.allowedTools,
      });
      tokensUsed += toolResult.tokensUsed;

      const obs = toolResult.ok
        ? `Tool ${toolId} succeeded: ${JSON.stringify(toolResult.data).slice(0, 400)}`
        : `Tool ${toolId} failed: ${toolResult.error ?? 'unknown error'}`;
      observations.push(obs);

      trace.push({
        step,
        phase: 'observation',
        toolId,
        summary: obs.slice(0, 240),
        tokensUsed: toolResult.tokensUsed,
      });
    }
  }

  return {
    status: 'max_steps_reached',
    answer: observations.slice(-1)[0] ?? 'Reached maximum reasoning steps without a final answer.',
    stepsUsed: stepCap,
    handoffsUsed,
    tokensUsed,
    trace,
  };
}
