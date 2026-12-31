import type { ConversationRecord, ProjectRecord } from '@/lib/v4/foundation';

export type ProjectTabId =
  'overview' | 'conversations' | 'knowledge' | 'agents' | 'workflows' | 'documents';

export interface ProjectTabDefinition {
  id: ProjectTabId;
  label: string;
  description: string;
}

export const PROJECT_WORKSPACE_TABS: readonly ProjectTabDefinition[] = [
  {
    id: 'overview',
    label: 'Overview',
    description: 'Project summary, real resource counts, and connected tool launchers.',
  },
  {
    id: 'conversations',
    label: 'Conversations',
    description: 'Project-scoped AI Chat threads linked to this project.',
  },
  {
    id: 'knowledge',
    label: 'Knowledge & Files',
    description: 'Consented workspace memories and Knowledge Hub ingestion.',
  },
  {
    id: 'agents',
    label: 'AI Agents',
    description: 'Saved workspace agents available to run inside this project.',
  },
  {
    id: 'workflows',
    label: 'Workflows',
    description: 'Reusable automation workflows associated with this workspace.',
  },
  {
    id: 'documents',
    label: 'Documents',
    description: 'Launch Doc Studio, Invoice Auditor, and Claim Evidence tools.',
  },
];

export interface ProjectResourceCounts {
  conversations: number;
  knowledgeMemories: number;
  agents: number;
  workflows: number;
}

export function filterProjectConversations(
  conversations: readonly ConversationRecord[],
  projectId: string
): ConversationRecord[] {
  return conversations.filter((conv) => conv.projectId === projectId);
}

export function summarizeProjectResources(params: {
  conversations: readonly ConversationRecord[];
  projectId: string;
  memoriesCount: number;
  agentsCount: number;
  workflowsCount: number;
}): ProjectResourceCounts {
  return {
    conversations: filterProjectConversations(params.conversations, params.projectId).length,
    knowledgeMemories: Math.max(0, params.memoriesCount),
    agents: Math.max(0, params.agentsCount),
    workflows: Math.max(0, params.workflowsCount),
  };
}

export function sortProjectsByUpdated(projects: readonly ProjectRecord[]): ProjectRecord[] {
  return [...projects].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}
