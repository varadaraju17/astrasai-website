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
  id: 'workspace' | 'studios' | 'developer' | 'organization';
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
        id: 'projects',
        label: 'Projects',
        href: '/workspace/projects',
        status: 'beta',
        phase: 'v4.4',
        description: 'Connected workspace projects grouping chats, knowledge, and runs.',
      },
      {
        id: 'ai-chat',
        label: 'AI Chat',
        href: '/workspace/chat',
        status: 'beta',
        phase: 'Phase 6',
        description:
          'Unified conversational workspace with projects, Brain routing, A2UI cards & memory.',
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
    ],
  },
  {
    id: 'studios',
    title: 'Studios & automation',
    items: [
      {
        id: 'document-intelligence',
        label: 'Doc Studio',
        href: '/tools/doc-studio',
        status: 'live',
        phase: 'Phase 2',
        description: 'Parse files, extract structured tables, and export PDF/XLSX/DOCX/PPTX.',
      },
      {
        id: 'automations',
        label: 'Automations',
        href: '/workspace/automations',
        status: 'beta',
        phase: 'v5.1',
        description: 'Timezone-aware cron schedules with fenced leases and simulation/live modes.',
      },
      {
        id: 'runs',
        label: 'Activity & Runs',
        href: '/workspace/runs',
        status: 'beta',
        phase: 'v4.4',
        description: 'Central execution history, approvals, replay status, and run traces.',
      },
      {
        id: 'prompts',
        label: 'Prompt Library',
        href: '/workspace/prompts',
        status: 'beta',
        phase: 'v5.1',
        description: 'Shared, versioned prompt templates for workspace teams and agents.',
      },
      {
        id: 'canvas',
        label: 'Canvas',
        href: '/workspace/canvas',
        status: 'beta',
        phase: 'v5.2',
        description: 'Visual brainstorming and collaborative artifact workspace.',
      },
      {
        id: 'research',
        label: 'Deep Research',
        href: '/workspace/research',
        status: 'beta',
        phase: 'v5.3',
        description: 'Structured multi-step synthesis and evidence-backed briefs.',
      },
      {
        id: 'spreadsheet',
        label: 'Spreadsheet',
        href: '/workspace/spreadsheet',
        status: 'beta',
        phase: 'v5.4',
        description: 'Tabular analysis, formulas, and structured data exports.',
      },
      {
        id: 'multilingual',
        label: 'Multilingual',
        href: '/workspace/multilingual',
        status: 'beta',
        phase: 'v5.1',
        description: 'Indian language translation and localized content studio.',
      },
    ],
  },
  {
    id: 'developer',
    title: 'Security, Shield & labs',
    items: [
      {
        id: 'shield',
        label: 'AI Shield',
        href: '/workspace/shield',
        status: 'live',
        phase: 'DPDP',
        description: 'Zero-token PII/secret redaction overview and outbound egress protection.',
      },
      {
        id: 'shield-governance',
        label: 'Shield Governance',
        href: '/workspace/shield/governance',
        status: 'beta',
        phase: 'DPDP',
        description: 'Consent notices, Rule 14 rights/erasure receipts & Rule 7 72h breach drills.',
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
        description: 'Create workspaces, invite members by email & inspect SHA-256 audit logs.',
      },
      {
        id: 'support',
        label: 'Support Intel',
        href: '/workspace/support',
        status: 'beta',
        phase: 'v4.4',
        description: 'Unanswered RAG questions, support triage & deflection insights.',
      },
      {
        id: 'portal-billing',
        label: 'Portal & Billing',
        href: '/workspace/portal-billing',
        status: 'beta',
        phase: 'v6.0',
        description: 'White-label client portal configuration and usage controls.',
      },
    ],
  },
];
