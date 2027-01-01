import { z } from 'zod';

export type WorkspaceRole = 'owner' | 'admin' | 'editor' | 'viewer';

export type WorkspacePermission =
  | 'workspace:read'
  | 'workspace:update'
  | 'workspace:delete'
  | 'members:read'
  | 'members:manage'
  | 'knowledge:read'
  | 'knowledge:write'
  | 'agents:read'
  | 'agents:write'
  | 'agents:run'
  | 'workflows:read'
  | 'workflows:write'
  | 'workflows:run'
  | 'audit:read';

export interface WorkspaceQuota {
  maxDailyRuns: number;
  maxMembers: number;
  maxKnowledgeChunks: number;
  confidentialOnly: boolean;
}

export interface OrgRecord {
  id: string;
  name: string;
  ownerUid: string;
  plan: 'free' | 'pro';
  createdAt: string;
  updatedAt: string;
}

export interface WorkspaceRecord {
  id: string;
  orgId: string;
  name: string;
  slug: string;
  ownerUid: string;
  description: string;
  quota: WorkspaceQuota;
  createdAt: string;
  updatedAt: string;
}

export interface WorkspaceMemberRecord {
  id: string;
  orgId: string;
  workspaceId: string;
  userId: string;
  email: string;
  role: WorkspaceRole;
  addedBy: string;
  createdAt: string;
}

export interface WorkspaceAuditEntry {
  id: string;
  seq: number;
  orgId: string;
  workspaceId: string;
  actorUid: string;
  actorEmail: string;
  action: string;
  target: string;
  details: string;
  prevHash: string;
  hash: string;
  createdAt: string;
}

export const DEFAULT_FREE_WORKSPACE_QUOTA: WorkspaceQuota = {
  maxDailyRuns: 30,
  maxMembers: 3,
  maxKnowledgeChunks: 60,
  confidentialOnly: false,
};

export const workspaceRoleSchema = z.enum(['owner', 'admin', 'editor', 'viewer']);

export const createWorkspaceSchema = z.object({
  orgName: z.string().trim().min(2).max(80).optional(),
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(240).optional().default(''),
  confidentialOnly: z.boolean().optional().default(false),
});

export const updateWorkspaceSchema = z
  .object({
    name: z.string().trim().min(2).max(80).optional(),
    description: z.string().trim().max(240).optional(),
    confidentialOnly: z.boolean().optional(),
  })
  .strict();

export const upsertMemberSchema = z.object({
  userId: z.string().trim().min(4).max(128).optional(),
  email: z.string().trim().email().max(160),
  role: z.enum(['admin', 'editor', 'viewer']),
});

export const removeMemberSchema = z.object({
  userId: z.string().trim().min(4).max(128),
});
