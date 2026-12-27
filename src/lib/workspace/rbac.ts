import type { WorkspacePermission, WorkspaceRole } from '@/lib/workspace/types';

const ROLE_RANK: Record<WorkspaceRole, number> = {
  viewer: 1,
  editor: 2,
  admin: 3,
  owner: 4,
};

const ROLE_PERMISSIONS: Record<WorkspaceRole, ReadonlySet<WorkspacePermission>> = {
  viewer: new Set<WorkspacePermission>([
    'workspace:read',
    'members:read',
    'knowledge:read',
    'agents:read',
    'workflows:read',
  ]),
  editor: new Set<WorkspacePermission>([
    'workspace:read',
    'members:read',
    'knowledge:read',
    'knowledge:write',
    'agents:read',
    'agents:write',
    'agents:run',
    'workflows:read',
    'workflows:write',
    'workflows:run',
  ]),
  admin: new Set<WorkspacePermission>([
    'workspace:read',
    'workspace:update',
    'members:read',
    'members:manage',
    'knowledge:read',
    'knowledge:write',
    'agents:read',
    'agents:write',
    'agents:run',
    'workflows:read',
    'workflows:write',
    'workflows:run',
    'audit:read',
  ]),
  owner: new Set<WorkspacePermission>([
    'workspace:read',
    'workspace:update',
    'workspace:delete',
    'members:read',
    'members:manage',
    'knowledge:read',
    'knowledge:write',
    'agents:read',
    'agents:write',
    'agents:run',
    'workflows:read',
    'workflows:write',
    'workflows:run',
    'audit:read',
  ]),
};

export function isRoleAtLeast(actual: WorkspaceRole, minimum: WorkspaceRole): boolean {
  return ROLE_RANK[actual] >= ROLE_RANK[minimum];
}

export function hasWorkspacePermission(
  role: WorkspaceRole,
  permission: WorkspacePermission
): boolean {
  return ROLE_PERMISSIONS[role].has(permission);
}

/**
 * Prevents privilege escalation: an actor cannot assign a role strictly higher
 * than their own, and only owners may grant/revoke ownership.
 */
export function canAssignWorkspaceRole(
  actorRole: WorkspaceRole,
  targetRole: WorkspaceRole
): boolean {
  if (!hasWorkspacePermission(actorRole, 'members:manage')) return false;
  if (targetRole === 'owner') return false;
  return ROLE_RANK[actorRole] > ROLE_RANK[targetRole] || actorRole === 'owner';
}

/**
 * Prevents peer admins from removing one another and blocks removing the owner.
 */
export function canRemoveWorkspaceMember(
  actorRole: WorkspaceRole,
  targetRole: WorkspaceRole
): boolean {
  if (!hasWorkspacePermission(actorRole, 'members:manage')) return false;
  if (targetRole === 'owner') return false;
  return ROLE_RANK[actorRole] > ROLE_RANK[targetRole];
}

export function assertWorkspaceTenantMatch(
  expectedWorkspaceId: string,
  expectedOrgId: string,
  resource: { workspaceId?: string; orgId?: string }
): { ok: true } | { ok: false; error: string } {
  if (!resource.workspaceId || !resource.orgId) {
    return { ok: false, error: 'Resource is missing tenant scope.' };
  }
  if (resource.workspaceId !== expectedWorkspaceId || resource.orgId !== expectedOrgId) {
    return { ok: false, error: 'Cross-tenant access denied.' };
  }
  return { ok: true };
}
