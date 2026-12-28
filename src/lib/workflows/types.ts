import { z } from 'zod';

export const WORKFLOW_NODE_TYPES = [
  'start',
  'user_input',
  'ai_model',
  'knowledge_retrieval',
  'agent',
  'http_request',
  'mcp_tool',
  'json_parser',
  'conditional',
  'loop',
  'transform',
  'human_approval',
  'notification',
  'delay',
  'output',
  'error_handler',
] as const;

export type WorkflowNodeType = (typeof WORKFLOW_NODE_TYPES)[number];

export interface WorkflowNodeConfig {
  label: string;
  description?: string;
  prompt?: string;
  toolId?: string;
  tier?: 'low' | 'medium' | 'high';
  maxIterations?: number;
  retries?: number;
  backoffMs?: number;
  delayMs?: number;
  conditionContains?: string;
  approvalMessage?: string;
  url?: string;
  template?: string;
  isConfidential?: boolean;
}

export interface WorkflowNodeDef {
  id: string;
  type: WorkflowNodeType;
  position: { x: number; y: number };
  data: WorkflowNodeConfig;
}

export interface WorkflowEdgeDef {
  id: string;
  source: string;
  target: string;
  label?: string;
}

export interface WorkflowDefinition {
  id: string;
  name: string;
  version: number;
  description: string;
  nodes: WorkflowNodeDef[];
  edges: WorkflowEdgeDef[];
}

export type NodeRunStatus = 'ok' | 'skipped' | 'awaiting_approval' | 'failed' | 'recovered';

export interface WorkflowNodeLog {
  nodeId: string;
  type: WorkflowNodeType;
  label: string;
  status: NodeRunStatus;
  attempts: number;
  tokensUsed: number;
  latencyMs: number;
  outputPreview: string;
  error?: string;
}

export interface WorkflowRunResult {
  runId: string;
  workflowId: string;
  workflowVersion: number;
  idempotencyKey?: string;
  deduplicated?: boolean;
  status: 'completed' | 'awaiting_approval' | 'rejected' | 'failed' | 'cancelled';
  actualCostUsd: number | null;
  currency?: 'USD';
  costStatus?: 'policy_free_only' | 'estimated' | 'unknown';
  conflict?: boolean;
  failureReason?: 'not_found' | 'conflict' | 'unavailable';
  totalTokensUsed: number;
  finalOutput: string;
  nodeLogs: WorkflowNodeLog[];
  checkpointNodeId?: string;
  createdAt: string;
}

export const workflowNodeTypeSchema = z.enum(WORKFLOW_NODE_TYPES);

export const workflowNodeSchema = z.object({
  id: z.string().trim().min(1).max(60),
  type: workflowNodeTypeSchema,
  position: z.object({ x: z.number(), y: z.number() }),
  data: z.object({
    label: z.string().trim().min(1).max(80),
    description: z.string().max(240).optional(),
    prompt: z.string().max(2_000).optional(),
    toolId: z.string().max(80).optional(),
    tier: z.enum(['low', 'medium', 'high']).optional(),
    maxIterations: z.number().int().min(1).max(5).optional(),
    retries: z.number().int().min(0).max(2).optional(),
    backoffMs: z.number().int().min(0).max(1_000).optional(),
    delayMs: z.number().int().min(0).max(1_000).optional(),
    conditionContains: z.string().max(120).optional(),
    approvalMessage: z.string().max(240).optional(),
    url: z.string().max(500).optional(),
    template: z.string().max(500).optional(),
    isConfidential: z.boolean().optional(),
  }),
});

export const workflowEdgeSchema = z.object({
  id: z.string().trim().min(1).max(80),
  source: z.string().trim().min(1).max(60),
  target: z.string().trim().min(1).max(60),
  label: z.string().max(60).optional(),
});

export const workflowDefinitionSchema = z.object({
  id: z.string().trim().min(1).max(60),
  name: z.string().trim().min(2).max(100),
  version: z.number().int().min(1).max(10_000),
  description: z.string().max(300),
  nodes: z.array(workflowNodeSchema).min(2).max(25),
  edges: z.array(workflowEdgeSchema).max(40),
});

export const workflowRunRequestSchema = z.object({
  workflow: workflowDefinitionSchema,
  inputText: z.string().max(20_000).optional().default(''),
  workspaceId: z.string().trim().min(1).max(80).optional(),
  idempotencyKey: z.string().trim().min(4).max(80).optional(),
  resumeRunId: z.string().uuid().optional(),
  approvalDecision: z.enum(['approved', 'rejected']).optional(),
  dryRunNoLlm: z.boolean().optional().default(true),
});
