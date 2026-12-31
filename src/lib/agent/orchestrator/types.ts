import { z } from 'zod';
import type { ModelTier } from '@/lib/ai/tieredModels';

export type AgentRoleKind =
  'supervisor' | 'deterministic_worker' | 'llm_worker' | 'verifier' | 'hitl_gate';

export interface AgentTemplate {
  id: string;
  name: string;
  category: 'research' | 'support' | 'sales' | 'marketing' | 'documents' | 'engineering' | 'seo';
  description: string;
  instructions: string;
  defaultTier: ModelTier;
  allowedTools: string[];
  maxSteps: number;
  tokenBudget: number;
  requiresApprovalForActions: boolean;
  confidentialOnly: boolean;
}

export interface OrchestratorStep {
  step: number;
  role: AgentRoleKind;
  name: string;
  status: 'ok' | 'skipped' | 'awaiting_approval' | 'blocked' | 'failed';
  tokensUsed: number;
  latencyMs: number;
  summary: string;
  toolId?: string;
}

export interface OrchestratorCheckpoint {
  runId: string;
  agentName: string;
  mode?: 'pipeline' | 'react';
  status:
    | 'completed'
    | 'max_steps_reached'
    | 'awaiting_approval'
    | 'rejected'
    | 'budget_exhausted'
    | 'cancelled'
    | 'failed';
  stepsCompleted: number;
  totalTokensUsed: number;
  tokenBudget: number;
  compactedEvidence: string;
  draftAnswer?: string;
  pendingApprovalReason?: string;
  pendingToolId?: string;
  createdAt: string;
}

export interface OrchestratorRunResult {
  runId: string;
  status: OrchestratorCheckpoint['status'];
  answer: string;
  modelId: string;
  provider: string;
  actualCostUsd: number | null;
  currency?: 'USD';
  shadowCostUsd: number;
  totalTokensUsed: number;
  verification?: {
    status: string;
    faithfulnessScore: number;
    unsupportedClaims: string[];
  };
  steps: OrchestratorStep[];
  checkpoint: OrchestratorCheckpoint;
}

export const agentConfigSchema = z.object({
  name: z.string().trim().min(2).max(80),
  instructions: z.string().trim().min(5).max(2_000),
  tier: z.enum(['low', 'medium', 'high']).default('medium'),
  allowedTools: z.array(z.string().trim().min(1).max(60)).max(8).default([]),
  maxSteps: z.number().int().min(1).max(4).default(3),
  tokenBudget: z.number().int().min(256).max(6_000).default(2_500),
  requiresApprovalForActions: z.boolean().default(true),
  confidentialOnly: z.boolean().default(false),
});

export const orchestratorRunRequestSchema = z.object({
  task: z.string().trim().min(3).max(4_000),
  workspaceId: z.string().trim().min(1).max(80).optional(),
  agent: agentConfigSchema,
  suppliedText: z.string().max(40_000).optional(),
  suppliedHtml: z.string().max(80_000).optional(),
  suppliedUrl: z.string().url().max(500).optional(),
  suppliedCsv: z.string().max(60_000).optional(),
  resumeRunId: z.string().uuid().optional(),
  approvalDecision: z.enum(['approved', 'rejected']).optional(),
  mode: z.enum(['pipeline', 'react']).optional().default('pipeline'),
});
