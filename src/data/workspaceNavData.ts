export type WorkspaceNavStatus = 'live' | 'beta' | 'planned';

export interface WorkspaceNavItem {
  id: string;
  label: string;
  href: string;
  status: WorkspaceNavStatus;
  phase: string;
  description: string;
}

export interface WorkspaceNavGroup {
  id: 'workspace' | 'developer' | 'organization';
  title: string;
  items: WorkspaceNavItem[];
}

export const WORKSPACE_NAV_GROUPS: readonly WorkspaceNavGroup[] = [
  {
    id: 'workspace',
    title: 'Workspace',
    items: [
      {
        id: 'overview',
        label: 'Overview',
        href: '/workspace',
        status: 'live',
        phase: 'Phase 1',
        description: 'Multi-tenant command surface, active modules, and rollout status.',
      },
      {
        id: 'playground',
        label: 'AI Playground',
        href: '/workspace/playground',
        status: 'beta',
        phase: 'Phase 2',
        description: 'Multi-model comparison, sampling controls, JSON mode & confidential gate.',
      },
      {
        id: 'agent-studio',
        label: 'Agent Studio',
        href: '/workspace/agents',
        status: 'beta',
        phase: 'Phase 3',
        description: '10 templates, tool allowlists, compaction, checkpoints & HITL approvals.',
      },
      {
        id: 'workflow-studio',
        label: 'Workflow Studio',
        href: '/workspace/workflows',
        status: 'beta',
        phase: 'Phase 4',
        description: 'React Flow DAG builder with 16 nodes, retries, checkpoints & trace overlay.',
      },
      {
        id: 'knowledge-hub',
        label: 'Knowledge Hub',
        href: '/tools/rag-sandbox',
        status: 'live',
        phase: 'Phase 2',
        description: 'Hybrid BM25 + vector RAG, citations, ACL tags, and embeddable widgets.',
      },
      {
        id: 'document-intelligence',
        label: 'Doc Intelligence',
        href: '/tools/doc-studio',
        status: 'live',
        phase: 'Phase 2',
        description: 'Parse files, extract structured tables, and export PDF/XLSX/DOCX/PPTX.',
      },
    ],
  },
  {
    id: 'developer',
    title: 'Developer Tools',
    items: [
      {
        id: 'ai-gateway',
        label: 'AI Gateway',
        href: '/workspace/observability',
        status: 'beta',
        phase: 'Phase 2',
        description: 'Free-only model lock, per-model RPD/TPD budgets, and kill switches.',
      },
      {
        id: 'mcp-integrations',
        label: 'MCP Integrations',
        href: '/workspace/agents#mcp',
        status: 'beta',
        phase: 'Phase 3',
        description: 'Stateless MCP server (/api/mcp) & SSRF-guarded allowlisted client.',
      },
      {
        id: 'evaluation-studio',
        label: 'Evaluation Studio',
        href: '/workspace/evals',
        status: 'beta',
        phase: 'Phase 5',
        description: 'Zero-token golden evals reporting Hit Rate@5, Recall, MRR & nDCG@5.',
      },
      {
        id: 'model-lab',
        label: 'Model Lab',
        href: '/workspace/model-lab',
        status: 'beta',
        phase: 'Phase 6',
        description: 'Tokenizer, VRAM/quantization, GPU-vs-API & labeled batching sim.',
      },
      {
        id: 'security-lab',
        label: 'Security Lab',
        href: '/workspace/security',
        status: 'beta',
        phase: 'Phase 5',
        description: 'OWASP LLM Top 10 matrix, red-team suite & live injection/PII sandbox.',
      },
      {
        id: 'observability',
        label: 'Observability',
        href: '/workspace/observability',
        status: 'beta',
        phase: 'Phase 5',
        description: 'Live free-tier budget counters, Redis/QStash status & free-only policy.',
      },
    ],
  },
  {
    id: 'organization',
    title: 'Organization',
    items: [
      {
        id: 'team-management',
        label: 'Team Management',
        href: '/workspace/team',
        status: 'beta',
        phase: 'Phase 1',
        description: 'Create workspaces, manage RBAC roles & inspect SHA-256 audit logs.',
      },
      {
        id: 'settings',
        label: 'Settings',
        href: '/dashboard?tab=profile',
        status: 'live',
        phase: 'Phase 1',
        description: 'Profile, privacy, saved previews, and account preferences.',
      },
      {
        id: 'usage-quotas',
        label: 'Usage and Quotas',
        href: '/dashboard?tab=activity',
        status: 'live',
        phase: 'Phase 1',
        description: 'Live daily quotas, activity history, and free-only policy.',
      },
    ],
  },
];
