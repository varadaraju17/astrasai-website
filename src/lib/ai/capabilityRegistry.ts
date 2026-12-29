import { AGENT_TEMPLATES } from '@/lib/agent/orchestrator/templates';
import { AGENT_SKILLS } from '@/lib/agent/registry';
import { listRegisteredTools } from '@/lib/agent/tools/registry';
import { WORKFLOW_TEMPLATES } from '@/lib/workflows/templates';

export type CapabilityKind = 'studio' | 'agent' | 'workflow' | 'tool';

export type CapabilityCostTier = 'zero' | 'free_tier';

export interface CapabilityDescriptor {
  id: string;
  sourceId: string;
  kind: CapabilityKind;
  name: string;
  description: string;
  href: string | null;
  requiresAuth: boolean;
  requiresApproval: boolean;
  costTier: CapabilityCostTier;
  exposeOverMcp: boolean;
  tags: readonly string[];
  status: 'enabled' | 'experimental' | 'beta';
}

export interface CapabilityFilter {
  kind?: CapabilityKind;
  zeroCostOnly?: boolean;
  mcpOnly?: boolean;
  requiresAuth?: boolean;
  query?: string;
}

export interface CapabilitySummary {
  total: number;
  byKind: Record<CapabilityKind, number>;
  zeroCostCount: number;
  mcpExposedCount: number;
  approvalGatedCount: number;
}

function buildCapabilityRegistry(): readonly CapabilityDescriptor[] {
  const entries: CapabilityDescriptor[] = [];

  for (const skill of AGENT_SKILLS) {
    entries.push({
      id: `studio:${skill.id}`,
      sourceId: skill.id,
      kind: 'studio',
      name: skill.name,
      description: skill.shortDesc,
      href: skill.studioHref,
      requiresAuth: skill.requiresAuth,
      requiresApproval: false,
      costTier: skill.modelFreeMode ? 'zero' : 'free_tier',
      exposeOverMcp: false,
      tags: ['studio', skill.phase, ...(skill.slashCommand ? [skill.slashCommand] : [])],
      status: skill.phase === 'live' ? 'enabled' : 'beta',
    });
  }

  for (const template of AGENT_TEMPLATES) {
    entries.push({
      id: `agent:${template.id}`,
      sourceId: template.id,
      kind: 'agent',
      name: template.name,
      description: template.description,
      href: '/workspace/agents',
      requiresAuth: true,
      requiresApproval: template.requiresApprovalForActions,
      costTier: 'free_tier',
      exposeOverMcp: false,
      tags: ['agent', template.category, ...template.allowedTools],
      status: 'enabled',
    });
  }

  for (const wf of WORKFLOW_TEMPLATES) {
    const hasApprovalNode = wf.nodes.some((n) => n.type === 'human_approval');
    const usesAiNode = wf.nodes.some((n) => n.type === 'ai_model');
    entries.push({
      id: `workflow:${wf.id}`,
      sourceId: wf.id,
      kind: 'workflow',
      name: wf.name,
      description: wf.description,
      href: '/workspace/workflows',
      requiresAuth: true,
      requiresApproval: hasApprovalNode,
      costTier: usesAiNode ? 'free_tier' : 'zero',
      exposeOverMcp: false,
      tags: ['workflow', `v${wf.version}`],
      status: 'enabled',
    });
  }

  for (const tool of listRegisteredTools()) {
    entries.push({
      id: `tool:${tool.id}`,
      sourceId: tool.id,
      kind: 'tool',
      name: tool.title,
      description: tool.description,
      href: '/workspace/agents#mcp',
      requiresAuth: tool.requiresAuth,
      requiresApproval: tool.requiresApproval,
      costTier: tool.costTier === 'zero' ? 'zero' : 'free_tier',
      exposeOverMcp: tool.exposeOverMcp,
      tags: ['tool', ...(tool.exposeOverMcp ? ['mcp'] : [])],
      status: 'enabled',
    });
  }

  return Object.freeze(entries);
}

/**
 * Single typed source of truth unifying Astras AI studios, agent templates,
 * workflow templates, and registered tools (including MCP-exposed tools).
 */
export const CAPABILITY_REGISTRY: readonly CapabilityDescriptor[] = buildCapabilityRegistry();

const capabilityById = new Map<string, CapabilityDescriptor>(
  CAPABILITY_REGISTRY.map((c) => [c.id, c])
);

export function getCapabilityById(id: string): CapabilityDescriptor | null {
  return capabilityById.get(id) ?? null;
}

export function listCapabilities(filter?: CapabilityFilter): CapabilityDescriptor[] {
  const q = filter?.query?.trim().toLowerCase() ?? '';
  return CAPABILITY_REGISTRY.filter((entry) => {
    if (filter?.kind && entry.kind !== filter.kind) return false;
    if (filter?.zeroCostOnly && entry.costTier !== 'zero') return false;
    if (filter?.mcpOnly && !entry.exposeOverMcp) return false;
    if (typeof filter?.requiresAuth === 'boolean' && entry.requiresAuth !== filter.requiresAuth) {
      return false;
    }
    if (q) {
      const hay =
        `${entry.name} ${entry.description} ${entry.tags.join(' ')} ${entry.sourceId}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function findCapabilitiesForIntent(intent: string, limit = 5): CapabilityDescriptor[] {
  const tokens = intent
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 2);
  if (tokens.length === 0) return [];

  return CAPABILITY_REGISTRY.map((entry) => {
    const nameLower = entry.name.toLowerCase();
    const descLower = entry.description.toLowerCase();
    const tagsLower = entry.tags.join(' ').toLowerCase();
    let score = 0;
    for (const token of tokens) {
      if (entry.sourceId.toLowerCase().includes(token)) score += 4;
      if (nameLower.includes(token)) score += 3;
      if (tagsLower.includes(token)) score += 2;
      if (descLower.includes(token)) score += 1;
    }
    // Slight deterministic preference for zero-cost tools on ties
    if (score > 0 && entry.costTier === 'zero') score += 0.25;
    return { entry, score };
  })
    .filter((row) => row.score > 0)
    .sort((a, b) => b.score - a.score || a.entry.id.localeCompare(b.entry.id))
    .slice(0, Math.max(1, Math.min(limit, 20)))
    .map((row) => row.entry);
}

export function getCapabilitySummary(): CapabilitySummary {
  const byKind: Record<CapabilityKind, number> = {
    studio: 0,
    agent: 0,
    workflow: 0,
    tool: 0,
  };
  let zeroCostCount = 0;
  let mcpExposedCount = 0;
  let approvalGatedCount = 0;

  for (const entry of CAPABILITY_REGISTRY) {
    byKind[entry.kind] += 1;
    if (entry.costTier === 'zero') zeroCostCount += 1;
    if (entry.exposeOverMcp) mcpExposedCount += 1;
    if (entry.requiresApproval) approvalGatedCount += 1;
  }

  return {
    total: CAPABILITY_REGISTRY.length,
    byKind,
    zeroCostCount,
    mcpExposedCount,
    approvalGatedCount,
  };
}
