export interface WorkspaceGoalOption {
  id: string;
  title: string;
  description: string;
  href: string;
  firstTask: string;
  ctaLabel: string;
  zeroCost: true;
}

export const WORKSPACE_GOALS: readonly WorkspaceGoalOption[] = [
  {
    id: 'support-bot',
    title: 'Build a customer support chatbot',
    description: 'Upload FAQs or policies and deploy a citation-backed widget with lead handoff.',
    href: '/tools/rag-sandbox',
    firstTask: 'Add your FAQ text, ask a test question, and preview the embeddable widget.',
    ctaLabel: 'Open Knowledge Hub',
    zeroCost: true,
  },
  {
    id: 'doc-analysis',
    title: 'Analyze business documents',
    description: 'Parse PDFs, invoices, or spreadsheets and export clean structured reports.',
    href: '/tools/doc-studio',
    firstTask: 'Upload a document or paste notes to extract tables and download DOCX/PDF/XLSX.',
    ctaLabel: 'Open Doc Studio',
    zeroCost: true,
  },
  {
    id: 'automate-tasks',
    title: 'Automate repetitive tasks',
    description: 'Design DAG workflows with retries, dry-run previews, and approval gates.',
    href: '/workspace/workflows',
    firstTask: 'Load a starter workflow template and run a 0-token dry-run preview.',
    ctaLabel: 'Open Workflows',
    zeroCost: true,
  },
  {
    id: 'marketing-content',
    title: 'Create marketing content',
    description: 'Draft launch copy, calendars, ad variations, and social assets fast.',
    href: '/tools/marketing-studio',
    firstTask: 'Pick a campaign template and generate channel-ready drafts in one pass.',
    ctaLabel: 'Open Marketing Studio',
    zeroCost: true,
  },
  {
    id: 'research-topic',
    title: 'Research a topic with citations',
    description: 'Ask Astras Brain in unified chat with saved projects and consented memory.',
    href: '/workspace/chat',
    firstTask: 'Start a conversation and ask Brain to plan and ground your next brief.',
    ctaLabel: 'Open AI Chat',
    zeroCost: true,
  },
  {
    id: 'build-agent',
    title: 'Build a custom AI agent',
    description: 'Pick least-privilege tools, token caps, and human approval gates.',
    href: '/workspace/agents',
    firstTask: 'Choose one of the 10 enterprise templates and run a bounded test task.',
    ctaLabel: 'Open Agent Studio',
    zeroCost: true,
  },
];

export const WORKSPACE_QUICK_LINKS: readonly {
  id: string;
  label: string;
  href: string;
  hint: string;
}[] = [
  { id: 'agents', label: 'Agent Studio', href: '/workspace/agents', hint: '10 templates + HITL' },
  { id: 'shield', label: 'AI Shield', href: '/workspace/shield', hint: '0-token PII guard' },
  {
    id: 'playground',
    label: 'AI Playground',
    href: '/workspace/playground',
    hint: 'Compare models',
  },
  { id: 'team', label: 'Team & access', href: '/workspace/team', hint: 'RBAC & audit chain' },
  {
    id: 'runs',
    label: 'Activity Center',
    href: '/workspace/runs',
    hint: 'Timelines & approvals',
  },
  {
    id: 'projects',
    label: 'Connected Projects',
    href: '/workspace/projects',
    hint: 'Chats, docs & agents',
  },
  {
    id: 'support',
    label: 'Astras Support',
    href: '/workspace/support',
    hint: 'Widgets & FAQ gaps',
  },
];
