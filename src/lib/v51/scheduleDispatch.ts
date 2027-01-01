import { getWorkflowDefById, WORKFLOW_TEMPLATES } from '@/lib/v4/workflowStore';
import type { WorkflowDefinition } from '@/lib/workflows/types';
import { isRoleAtLeast } from '@/lib/workspace/rbac';
import { getWorkspaceForMember } from '@/lib/workspace/store';

export type WorkflowAuthResult =
  | {
      ok: true;
      workflow: WorkflowDefinition;
      workspaceId: string | null;
      isTemplate: boolean;
    }
  | {
      ok: false;
      status: 403 | 404;
      reason: 'workflow_not_found' | 'tenant_mismatch' | 'access_revoked';
      error: string;
    };

/**
 * Shared authorization check used at BOTH schedule creation and cron dispatch.
 * Guarantees a schedule cannot reference another tenant's workflow, a deleted workflow,
 * or execute after the creator's workspace access is revoked.
 */
export async function authorizeScheduleWorkflow(params: {
  workflowId: string;
  workspaceId?: string | null;
  actorUid: string;
  isPlatformAdmin?: boolean;
}): Promise<WorkflowAuthResult> {
  const wsId = params.workspaceId?.trim() || null;
  const isAdmin = params.isPlatformAdmin === true;

  if (wsId) {
    const member = await getWorkspaceForMember(wsId, params.actorUid, isAdmin);
    if (!member) {
      return {
        ok: false,
        status: 404,
        reason: 'access_revoked',
        error: 'Workspace access not found or revoked.',
      };
    }
    if (!isRoleAtLeast(member.role, 'editor')) {
      return {
        ok: false,
        status: 403,
        reason: 'access_revoked',
        error: 'Editor, admin, or owner role required for scheduled workflows.',
      };
    }
  }

  const template = WORKFLOW_TEMPLATES.find((tpl) => tpl.id === params.workflowId) ?? null;
  if (template) {
    return {
      ok: true,
      isTemplate: true,
      workspaceId: wsId,
      workflow: {
        id: template.id,
        name: template.name,
        description: template.description ?? '',
        version: template.version,
        nodes: template.nodes,
        edges: template.edges,
      },
    };
  }

  const def = await getWorkflowDefById(params.workflowId);
  if (!def) {
    return {
      ok: false,
      status: 404,
      reason: 'workflow_not_found',
      error: 'Target workflow definition not found or deleted.',
    };
  }

  if (def.workspaceId) {
    if (wsId && def.workspaceId !== wsId) {
      return {
        ok: false,
        status: 404,
        reason: 'tenant_mismatch',
        error: 'Workflow does not belong to the selected workspace.',
      };
    }
    const member = await getWorkspaceForMember(def.workspaceId, params.actorUid, isAdmin);
    if (!member || !isRoleAtLeast(member.role, 'editor')) {
      return {
        ok: false,
        status: 403,
        reason: 'access_revoked',
        error: 'Caller no longer has editor access to the workflow workspace.',
      };
    }
    return {
      ok: true,
      isTemplate: false,
      workspaceId: def.workspaceId,
      workflow: {
        id: def.id,
        name: def.name,
        description: def.description ?? '',
        version: def.version,
        nodes: def.nodes,
        edges: def.edges,
      },
    };
  }

  // Personal workflow (no workspaceId) — strictly owner or platform admin only
  if (def.ownerUid !== params.actorUid && !isAdmin) {
    return {
      ok: false,
      status: 404,
      reason: 'tenant_mismatch',
      error: 'Target workflow definition not found.',
    };
  }
  if (wsId) {
    return {
      ok: false,
      status: 403,
      reason: 'tenant_mismatch',
      error: 'Personal workflows cannot be scheduled under a shared workspace.',
    };
  }

  return {
    ok: true,
    isTemplate: false,
    workspaceId: null,
    workflow: {
      id: def.id,
      name: def.name,
      description: def.description ?? '',
      version: def.version,
      nodes: def.nodes,
      edges: def.edges,
    },
  };
}
