import { z } from 'zod';

export type ProjectVisibility = 'workspace' | 'private';
export type MemoryScope = 'user' | 'agent' | 'project' | 'workspace';
export type ConversationRole = 'user' | 'assistant' | 'system';

export interface ProjectRecord {
  id: string;
  orgId: string;
  workspaceId: string;
  name: string;
  description: string;
  visibility: ProjectVisibility;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface ConversationRecord {
  id: string;
  userId: string;
  workspaceId?: string;
  orgId?: string;
  projectId?: string;
  agentId?: string;
  title: string;
  messageCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ConversationMessageRecord {
  id: string;
  conversationId: string;
  userId: string;
  role: ConversationRole;
  content: string;
  modelId?: string;
  tokensUsed?: number;
  citations?: number[];
  createdAt: string;
}

export interface AgentMemoryRecord {
  id: string;
  scope: MemoryScope;
  ownerUid: string;
  workspaceId?: string;
  orgId?: string;
  projectId?: string;
  agentId?: string;
  fact: string;
  sourceRef?: string;
  consentedAt: string;
  expiresAt?: string;
  createdAt: string;
  updatedAt: string;
}

export const createProjectSchema = z.object({
  workspaceId: z.string().trim().min(1).max(80),
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(300).optional().default(''),
  visibility: z.enum(['workspace', 'private']).optional().default('workspace'),
});

export const createConversationSchema = z.object({
  title: z.string().trim().min(1).max(100),
  workspaceId: z.string().trim().min(1).max(80).optional(),
  projectId: z.string().trim().min(1).max(80).optional(),
  agentId: z.string().trim().min(1).max(80).optional(),
});

export const appendMessageSchema = z.object({
  role: z.enum(['user', 'assistant', 'system']),
  content: z.string().trim().min(1).max(16_000),
  modelId: z.string().trim().max(100).optional(),
  tokensUsed: z.number().int().min(0).max(500_000).optional(),
  citations: z.array(z.number().int().min(1).max(500)).max(20).optional(),
});

export const createMemorySchema = z.object({
  scope: z.enum(['user', 'agent', 'project', 'workspace']),
  fact: z.string().trim().min(4).max(500),
  consent: z.literal(true),
  workspaceId: z.string().trim().min(1).max(80).optional(),
  projectId: z.string().trim().min(1).max(80).optional(),
  agentId: z.string().trim().min(1).max(80).optional(),
  sourceRef: z.string().trim().max(120).optional(),
  ttlDays: z.number().int().min(1).max(365).optional(),
});

export function normalizeMemoryFactKey(fact: string): string {
  return fact.toLowerCase().replace(/\s+/g, ' ').trim();
}
