import { redactPiiText } from '@/lib/agent/rag/piiGuard';
import type { ConversationRecord, ProjectRecord, ProjectVisibility } from '@/lib/v4/foundation';

export class ProjectExportAccessError extends Error {
  constructor(message = 'Access denied for project resource.') {
    super(message);
    this.name = 'ProjectExportAccessError';
  }
}

export interface ProjectResourceAccessParams {
  projectWorkspaceId?: string | null;
  userWorkspaceIds: readonly string[];
  ownerUid?: string | null;
  actorUid?: string | null;
  visibility?: ProjectVisibility;
}

export interface BuildProjectExportBundleParams {
  project: ProjectRecord;
  conversations: readonly ConversationRecord[];
  memoryCount: number;
  actorUid?: string | null;
  userWorkspaceIds?: readonly string[];
  exportedAt?: string;
}

export interface ExportedProjectSummary {
  id: string;
  workspaceId: string;
  name: string;
  description: string;
  visibility: ProjectVisibility;
  createdAt: string;
  updatedAt: string;
}

export interface ExportedConversationSummary {
  id: string;
  title: string;
  messageCount: number;
  projectId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectExportBundle {
  version: 'v4.1';
  exportedAt: string;
  project: ExportedProjectSummary;
  conversations: ExportedConversationSummary[];
  stats: {
    conversationCount: number;
    totalMessages: number;
    memoryCount: number;
  };
}

const INTERNAL_TOKEN_RE =
  /\b(?:Bearer\s+[A-Za-z0-9._~+/=-]{12,}|(?:internal|session|refresh|access)[_-]?token\s*[:=]\s*[^\s,;]+|tok_[A-Za-z0-9_-]{12,})\b/gi;

/**
 * Strips API keys, JWTs, bearer tokens, and internal session tokens from exported text.
 */
export function stripInternalTokens(text: string): string {
  if (!text) return '';
  const piiClean = redactPiiText(text).redactedText;
  return piiClean.replace(INTERNAL_TOKEN_RE, '[REDACTED_TOKEN]');
}

/**
 * Verifies whether an actor can access a project resource within workspace/ownership boundaries.
 * Always denies cross-workspace access when the actor is not a member of `projectWorkspaceId`.
 */
export function canAccessProjectResource(params: ProjectResourceAccessParams): boolean {
  const actorUid = params.actorUid?.trim() ?? '';
  if (!actorUid) return false;

  const workspaceId = params.projectWorkspaceId?.trim() ?? '';
  const ownerUid = params.ownerUid?.trim() ?? '';

  if (workspaceId) {
    const isWorkspaceMember = params.userWorkspaceIds.some((id) => id.trim() === workspaceId);
    if (!isWorkspaceMember) return false;
    if (params.visibility === 'private') {
      return Boolean(ownerUid && ownerUid === actorUid);
    }
    return true;
  }

  return Boolean(ownerUid && ownerUid === actorUid);
}

/**
 * Builds a sanitized project export bundle, verifying ownership/workspace access when actor
 * context is provided, filtering out cross-project/cross-workspace threads, and stripping
 * internal identifiers and secret tokens.
 */
export function buildProjectExportBundle(
  params: BuildProjectExportBundleParams
): ProjectExportBundle {
  const { project, conversations, memoryCount, actorUid, userWorkspaceIds, exportedAt } = params;

  if (actorUid !== undefined || userWorkspaceIds !== undefined) {
    const allowed = canAccessProjectResource({
      projectWorkspaceId: project.workspaceId,
      userWorkspaceIds: userWorkspaceIds ?? [],
      ownerUid: project.createdBy,
      actorUid: actorUid ?? null,
      visibility: project.visibility,
    });
    if (!allowed) {
      throw new ProjectExportAccessError(
        'Access denied: actor does not have permission to export this project.'
      );
    }
  }

  const scopedConversations: ExportedConversationSummary[] = conversations
    .filter((conv) => {
      if (conv.workspaceId && conv.workspaceId !== project.workspaceId) return false;
      if (conv.projectId && conv.projectId !== project.id) return false;
      return true;
    })
    .map((conv) => ({
      id: conv.id,
      title: stripInternalTokens(conv.title),
      messageCount: Math.max(0, Math.floor(conv.messageCount || 0)),
      ...(conv.projectId ? { projectId: conv.projectId } : {}),
      createdAt: conv.createdAt,
      updatedAt: conv.updatedAt,
    }));

  const safeMemoryCount = Number.isFinite(memoryCount) ? Math.max(0, Math.floor(memoryCount)) : 0;
  const totalMessages = scopedConversations.reduce((sum, conv) => sum + conv.messageCount, 0);

  return {
    version: 'v4.1',
    exportedAt: exportedAt ?? new Date().toISOString(),
    project: {
      id: project.id,
      workspaceId: project.workspaceId,
      name: stripInternalTokens(project.name),
      description: stripInternalTokens(project.description),
      visibility: project.visibility,
      createdAt: project.createdAt,
      updatedAt: project.updatedAt,
    },
    conversations: scopedConversations,
    stats: {
      conversationCount: scopedConversations.length,
      totalMessages,
      memoryCount: safeMemoryCount,
    },
  };
}
