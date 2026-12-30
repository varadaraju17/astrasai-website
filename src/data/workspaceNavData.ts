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
        id: 'ai-chat',
        label: 'AI Chat',
        href: '/workspace/chat',
        status: 'beta',
        phase: 'Phase 6',
        description:
          'Unified conversational workspace with projects, Brain routing & consented memory.',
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
        id: 'agent-studio',
        label: 'Agent Studio',
        href: '/workspace/agents',
        status: 'beta',
        phase: 'Phase 3',
        description: '10 templates, MCP tools, compaction, checkpoints & HITL approvals.',
      },
      {
        id: 'workflow-studio',
        label: 'Workflows',
        href: '/workspace/workflows',
        status: 'beta',
        phase: 'Phase 4',
        description: 'React Flow DAG builder with 16 nodes, retries, checkpoints & trace overlay.',
      },
      {
        id: 'document-intelligence',
        label: 'Doc Studio',
        href: '/tools/doc-studio',
        status: 'live',
        phase: 'Phase 2',
        description: 'Parse files, extract structured tables, and export PDF/XLSX/DOCX/PPTX.',
      },
    ],
  },
  {
    id: 'developer',
    title: 'Advanced tools',
    items: [
      {
        id: 'playground',
        label: 'AI Playground',
        href: '/workspace/playground',
        status: 'beta',
        phase: 'Phase 2',
        description: 'Multi-model comparison, sampling controls, JSON mode & confidential gate.',
      },
      {
        id: 'evaluation-studio',
        label: 'Evals',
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
        description: 'OWASP LLM Top 10 matrix, red-team suite, AI Shield & live PII sandbox.',
      },
      {
        id: 'observability',
        label: 'Observability',
        href: '/workspace/observability',
        status: 'beta',
        phase: 'Phase 5',
        description: 'AI Gateway free-tier budgets, Redis/QStash status & kill switches.',
      },
    ],
  },
  {
    id: 'organization',
    title: 'Organization',
    items: [
      {
        id: 'team-management',
        label: 'Team & access',
        href: '/workspace/team',
        status: 'beta',
        phase: 'Phase 1',
        description: 'Create workspaces, manage RBAC roles & inspect SHA-256 audit logs.',
      },
    ],
  },
];
