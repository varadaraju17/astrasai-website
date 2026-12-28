import { AGENT_TEMPLATES } from '@/lib/agent/orchestrator/templates';
import type { AgentTemplate } from '@/lib/agent/orchestrator/types';
import { getRegisteredTool } from '@/lib/agent/tools/registry';

export type BrainIntentId =
  | 'seo_audit'
  | 'invoice_audit'
  | 'rag_qa'
  | 'marketing_campaign'
  | 'claim_verification'
  | 'sales_proposal'
  | 'general_agent';

export interface BrainPlanStep {
  order: number;
  kind: 'tool' | 'agent' | 'approval' | 'verify';
  targetId: string;
  description: string;
  requiresApproval: boolean;
}

export interface BrainRoutePlan {
  intent: BrainIntentId;
  confidence: number;
  selectedTemplate: AgentTemplate;
  recommendedTools: string[];
  needsClarification: boolean;
  clarificationQuestions: string[];
  steps: BrainPlanStep[];
  routingReason: string;
}

interface IntentRule {
  intent: BrainIntentId;
  pattern: RegExp;
  templateId: string;
  tools: string[];
  reason: string;
}

const INTENT_RULES: IntentRule[] = [
  {
    intent: 'seo_audit',
    pattern:
      /\b(?:seo|meta\s+tags?|canonical|sitemap|robots\.txt|lighthouse|website\s+audit|page\s+speed|url)\b/i,
    templateId: 'seo-researcher',
    tools: ['audit_seo_html'],
    reason: 'Matched SEO/website audit objective; routing to zero-token SEO & URL analyzers first.',
  },
  {
    intent: 'invoice_audit',
    pattern:
      /\b(?:invoice|gst|reconcil|spreadsheet|csv|ledger|billing\s+audit|line\s+items?|tax\s+audit)\b/i,
    templateId: 'doc-analyst',
    tools: ['audit_invoice_csv', 'search_supplied_text'],
    reason:
      'Matched invoice/tabular reconciliation objective; routing to deterministic invoice CSV auditor.',
  },
  {
    intent: 'claim_verification',
    pattern:
      /\b(?:verify\s+claims?|fact[\s-]?check|citation|hallucinat|evidence\s+check|compare\s+documents?)\b/i,
    templateId: 'business-researcher',
    tools: ['extract_claim_evidence', 'search_supplied_text'],
    reason: 'Matched evidence/claim verification objective; routing to Claim Evidence Kit + BM25.',
  },
  {
    intent: 'rag_qa',
    pattern:
      /\b(?:knowledge\s+base|rag|policy|from\s+my\s+docs?|uploaded\s+files?|handbook|sop)\b/i,
    templateId: 'knowledge-assistant',
    tools: ['search_supplied_text', 'extract_claim_evidence'],
    reason: 'Matched knowledge-base Q&A objective; routing to grounded hybrid retrieval.',
  },
  {
    intent: 'marketing_campaign',
    pattern:
      /\b(?:marketing|campaign|ad\s+copy|social\s+post|brand\s+voice|launch\s+plan|email\s+sequence)\b/i,
    templateId: 'marketing-strategist',
    tools: ['search_supplied_text'],
    reason: 'Matched marketing/campaign objective; routing to Marketing Strategist.',
  },
  {
    intent: 'sales_proposal',
    pattern:
      /\b(?:sales\s+proposal|export\s+quote|international\s+buyer|pitch\s+deck|rfp|pricing\s+quote)\b/i,
    templateId: 'export-sales-assistant',
    tools: ['search_supplied_text', 'extract_claim_evidence'],
    reason: 'Matched sales proposal objective; routing to Export Sales Assistant.',
  },
];

export function classifyBrainIntent(
  goal: string,
  context?: {
    hasUrl?: boolean;
    hasCsv?: boolean;
    hasText?: boolean;
  }
): BrainRoutePlan {
  const trimmed = goal.trim();
  const hasInlineUrl = /https?:\/\/\S+/i.test(trimmed);
  const matched = INTENT_RULES.find((r) => r.pattern.test(trimmed));

  const intent: BrainIntentId = matched?.intent ?? 'general_agent';
  const templateId = matched?.templateId ?? 'business-researcher';
  const selectedTemplate = AGENT_TEMPLATES.find((t) => t.id === templateId) ?? AGENT_TEMPLATES[0];

  const candidateTools = (matched?.tools ?? selectedTemplate.allowedTools).filter(
    (id) => getRegisteredTool(id) !== null
  );

  const clarificationQuestions: string[] = [];
  if (intent === 'seo_audit' && !context?.hasUrl && !hasInlineUrl) {
    clarificationQuestions.push(
      'Which website URL (https://...) should Astras AI inspect for SEO?'
    );
  }
  if (intent === 'invoice_audit' && !context?.hasCsv && !context?.hasText) {
    clarificationQuestions.push('Please attach or paste the CSV/invoice rows to audit.');
  }

  const steps: BrainPlanStep[] = candidateTools.map((toolId, idx) => {
    const tool = getRegisteredTool(toolId);
    return {
      order: idx + 1,
      kind: 'tool',
      targetId: toolId,
      description: `Run ${tool?.title ?? toolId} (0-token pre-pass)`,
      requiresApproval: Boolean(tool?.requiresApproval),
    };
  });

  steps.push({
    order: steps.length + 1,
    kind: 'agent',
    targetId: selectedTemplate.id,
    description: `Synthesize grounded deliverable via ${selectedTemplate.name}`,
    requiresApproval: selectedTemplate.requiresApprovalForActions,
  });

  steps.push({
    order: steps.length + 1,
    kind: 'verify',
    targetId: 'extract_claim_evidence',
    description: 'Verify citations and flag unsupported claims',
    requiresApproval: false,
  });

  return {
    intent,
    confidence: matched ? 0.88 : 0.62,
    selectedTemplate,
    recommendedTools: candidateTools,
    needsClarification: clarificationQuestions.length > 0,
    clarificationQuestions,
    steps,
    routingReason:
      matched?.reason ??
      'No specialized keyword matched; defaulting to Business Research Agent with strict grounding.',
  };
}
