import type { z } from 'zod';

export type ToolCostTier = 'zero' | 'low' | 'medium';
export type ToolSideEffect = 'read' | 'write' | 'external';

export interface ToolExecutionContext {
  requestId: string;
  userId?: string;
  workspaceId?: string;
  role?: 'user' | 'client' | 'admin';
  signal?: AbortSignal;
}

export interface ToolExecutionResult<TOutput = unknown> {
  ok: boolean;
  toolId: string;
  data?: TOutput;
  error?: string;
  tokensUsed: number;
  latencyMs: number;
  truncated?: boolean;
}

/**
 * Single source of truth tool contract shared by:
 * - Internal bounded agent loop / orchestrator (Phase 3)
 * - Stateless MCP server at /api/mcp (Phase 3)
 * - Visual workflow builder nodes (Phase 4)
 */
export interface AstrasToolDefinition<
  TInput extends z.ZodTypeAny = z.ZodTypeAny,
  TOutput = unknown,
> {
  id: string;
  title: string;
  description: string;
  costTier: ToolCostTier;
  sideEffect: ToolSideEffect;
  requiresAuth: boolean;
  requiresApproval: boolean;
  exposeOverMcp: boolean;
  inputSchema: TInput;
  execute: (
    input: z.infer<TInput>,
    ctx: ToolExecutionContext
  ) => Promise<Omit<ToolExecutionResult<TOutput>, 'toolId' | 'latencyMs'>>;
}
