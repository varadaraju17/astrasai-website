import type {
  AstrasToolDefinition,
  ToolExecutionContext,
  ToolExecutionResult,
} from '@/lib/agent/tools/types';
import { ZERO_COST_TOOLS } from '@/lib/agent/tools/zeroCostTools';

const toolMap = new Map<string, AstrasToolDefinition>();
for (const tool of ZERO_COST_TOOLS) {
  toolMap.set(tool.id, tool);
}

export function listRegisteredTools(options?: {
  mcpOnly?: boolean;
  zeroCostOnly?: boolean;
}): AstrasToolDefinition[] {
  const all = Array.from(toolMap.values());
  return all.filter((tool) => {
    if (options?.mcpOnly && !tool.exposeOverMcp) return false;
    if (options?.zeroCostOnly && tool.costTier !== 'zero') return false;
    return true;
  });
}

export function getRegisteredTool(toolId: string): AstrasToolDefinition | null {
  return toolMap.get(toolId) ?? null;
}

/**
 * Safe single-tool executor enforcing allowlist lookup, auth check,
 * HITL approval flag, and Zod schema validation before invoking any handler.
 */
export async function executeRegisteredTool(
  toolId: string,
  rawInput: unknown,
  ctx: ToolExecutionContext,
  options?: { approved?: boolean; allowlist?: readonly string[] }
): Promise<ToolExecutionResult> {
  const started = Date.now();
  const tool = toolMap.get(toolId);
  if (!tool) {
    return {
      ok: false,
      toolId,
      error: 'Tool is not registered.',
      tokensUsed: 0,
      latencyMs: Date.now() - started,
    };
  }
  if (options?.allowlist && !options.allowlist.includes(toolId)) {
    return {
      ok: false,
      toolId,
      error: 'Tool is not permitted by this agent allowlist.',
      tokensUsed: 0,
      latencyMs: Date.now() - started,
    };
  }
  if (tool.requiresAuth && !ctx.userId) {
    return {
      ok: false,
      toolId,
      error: 'Authentication required to execute this tool.',
      tokensUsed: 0,
      latencyMs: Date.now() - started,
    };
  }
  if (tool.requiresApproval && !options?.approved) {
    return {
      ok: false,
      toolId,
      error: 'Human approval required before executing this action.',
      tokensUsed: 0,
      latencyMs: Date.now() - started,
    };
  }
  if (ctx.signal?.aborted) {
    return {
      ok: false,
      toolId,
      error: 'Tool execution cancelled.',
      tokensUsed: 0,
      latencyMs: Date.now() - started,
    };
  }

  const parsed = tool.inputSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      toolId,
      error: 'Invalid tool input schema.',
      tokensUsed: 0,
      latencyMs: Date.now() - started,
    };
  }

  try {
    const out = await tool.execute(parsed.data, ctx);
    return {
      ...out,
      toolId,
      latencyMs: Date.now() - started,
    };
  } catch {
    return {
      ok: false,
      toolId,
      error: 'Tool execution failed.',
      tokensUsed: 0,
      latencyMs: Date.now() - started,
    };
  }
}
