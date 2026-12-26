import type { WorkflowDefinition } from '@/lib/workflows/types';

export const WORKFLOW_TEMPLATES: readonly WorkflowDefinition[] = [
  {
    id: 'seo-growth-brief',
    name: 'SEO Audit & Evidence Brief',
    version: 1,
    description:
      'Runs deterministic claim extraction + transform + conditional check + HITL review before final output.',
    nodes: [
      {
        id: 'n1',
        type: 'start',
        position: { x: 40, y: 120 },
        data: { label: 'Start' },
      },
      {
        id: 'n2',
        type: 'user_input',
        position: { x: 220, y: 120 },
        data: { label: 'Brief Input' },
      },
      {
        id: 'n3',
        type: 'mcp_tool',
        position: { x: 420, y: 120 },
        data: {
          label: 'Claim Evidence Tool',
          toolId: 'extract_claim_evidence',
          retries: 1,
          backoffMs: 50,
        },
      },
      {
        id: 'n4',
        type: 'transform',
        position: { x: 640, y: 120 },
        data: {
          label: 'Format Brief',
          template: 'Audit Summary ({{chars}} chars):\n{{prev}}',
        },
      },
      {
        id: 'n5',
        type: 'human_approval',
        position: { x: 850, y: 120 },
        data: {
          label: 'Review & Approve',
          approvalMessage: 'Approve publishing or exporting this brief?',
        },
      },
      {
        id: 'n6',
        type: 'output',
        position: { x: 1060, y: 120 },
        data: { label: 'Final Output' },
      },
    ],
    edges: [
      { id: 'e1-2', source: 'n1', target: 'n2' },
      { id: 'e2-3', source: 'n2', target: 'n3' },
      { id: 'e3-4', source: 'n3', target: 'n4' },
      { id: 'e4-5', source: 'n4', target: 'n5' },
      { id: 'e5-6', source: 'n5', target: 'n6' },
    ],
  },
  {
    id: 'rag-support-triage',
    name: 'RAG Grounded Support Triage',
    version: 1,
    description:
      'Retrieves matching passages via 0-token BM25, parses JSON summary, checks refund condition, and drafts output.',
    nodes: [
      { id: 's1', type: 'start', position: { x: 40, y: 120 }, data: { label: 'Start' } },
      {
        id: 's2',
        type: 'knowledge_retrieval',
        position: { x: 240, y: 120 },
        data: { label: 'BM25 Retrieve' },
      },
      {
        id: 's3',
        type: 'conditional',
        position: { x: 460, y: 120 },
        data: { label: 'Check "refund"', conditionContains: 'refund' },
      },
      {
        id: 's4',
        type: 'notification',
        position: { x: 680, y: 120 },
        data: { label: 'Draft Escalation Note' },
      },
      { id: 's5', type: 'output', position: { x: 890, y: 120 }, data: { label: 'Output' } },
    ],
    edges: [
      { id: 'es1', source: 's1', target: 's2' },
      { id: 'es2', source: 's2', target: 's3' },
      { id: 'es3', source: 's3', target: 's4' },
      { id: 'es4', source: 's4', target: 's5' },
    ],
  },
  {
    id: 'ai-executive-summary',
    name: 'AI Model Executive Synthesis',
    version: 1,
    description:
      'Passes input through free-only AI model synthesis with safe error recovery handler and final output.',
    nodes: [
      { id: 'a1', type: 'start', position: { x: 40, y: 120 }, data: { label: 'Start' } },
      {
        id: 'a2',
        type: 'ai_model',
        position: { x: 250, y: 120 },
        data: {
          label: 'Free-Only LLM',
          tier: 'low',
          prompt: 'Summarize the key takeaways in 3 concise bullets.',
          retries: 1,
        },
      },
      {
        id: 'a3',
        type: 'error_handler',
        position: { x: 470, y: 120 },
        data: { label: 'Safe Fallback Handler' },
      },
      { id: 'a4', type: 'output', position: { x: 690, y: 120 }, data: { label: 'Output' } },
    ],
    edges: [
      { id: 'ea1', source: 'a1', target: 'a2' },
      { id: 'ea2', source: 'a2', target: 'a3' },
      { id: 'ea3', source: 'a3', target: 'a4' },
    ],
  },
];
