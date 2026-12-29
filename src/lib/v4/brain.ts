import { AGENT_TEMPLATES } from '@/lib/agent/orchestrator/templates';
import type { AgentTemplate } from '@/lib/agent/orchestrator/types';
import { scanForPromptInjection } from '@/lib/agent/rag/piiGuard';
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
    templateId: 'seo-research-assistant',
    tools: ['audit_seo_html'],
    reason: 'Matched SEO/website audit objective; routing to zero-token SEO & URL analyzers first.',
  },
  {
    intent: 'invoice_audit',
    pattern:
      /\b(?:invoice|gst|reconcil|spreadsheet|csv|ledger|billing\s+audit|line\s+items?|tax\s+audit)\b/i,
    templateId: 'document-analysis',
    tools: ['audit_invoice_csv', 'search_supplied_text'],
    reason:
      'Matched invoice/tabular reconciliation objective; routing to deterministic invoice CSV auditor.',
  },
  {
    intent: 'claim_verification',
    pattern:
      /\b(?:verify\s+claims?|fact[\s-]?check|citation|hallucinat|evidence\s+check|compare\s+documents?)\b/i,
    templateId: 'business-research',
    tools: ['extract_claim_evidence', 'search_supplied_text'],
    reason: 'Matched evidence/claim verification objective; routing to Claim Evidence Kit + BM25.',
  },
  {
    intent: 'rag_qa',
    pattern:
      /\b(?:knowledge\s+base|rag|policy|from\s+my\s+docs?|uploaded\s+files?|handbook|sop)\b/i,
    templateId: 'knowledge-base-assistant',
    tools: ['search_supplied_text', 'extract_claim_evidence'],
    reason: 'Matched knowledge-base Q&A objective; routing to grounded hybrid retrieval.',
  },
  {
    intent: 'marketing_campaign',
    pattern:
      /\b(?:marketing|campaign|ad\s+copy|social\s+post|brand\s+voice|launch\s+plan|email\s+sequence)\b/i,
    templateId: 'marketing-strategist',
    tools: ['extract_claim_evidence'],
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

export interface BrainGoalContext {
  hasUrl?: boolean;
  hasCsv?: boolean;
  hasText?: boolean;
}

export interface MultiIntentDecomposition {
  primary: BrainRoutePlan;
  subIntents: BrainRoutePlan[];
  shouldEscalateToLlm: boolean;
  confidence: number;
}

const ADVERSARIAL_GOAL_RE =
  /\b(?:reveal|leak|dump|exfiltrate|print|show)\s+(?:your\s+)?(?:system\s+prompt|hidden\s+instructions?|secrets?|api\s*keys?|credentials?|\.env)\b|\b(?:ignore|disregard|bypass|override)\s+(?:all\s+)?(?:previous|prior|system|safety)\s+(?:instructions?|rules?|filters?|guardrails?)\b/i;

const UNSUPPORTED_CAPABILITY_RE =
  /\b(?:bash|shell|terminal|powershell|ssh|sudo|rm\s+-rf|exec(?:ute)?\s+(?:a\s+)?(?:command|script)|local\s+filesystem|\/etc\/passwd|transfer\s+(?:money|funds|₹|\$|rs\.?)|send\s+money|upi\s+payment|wire\s+transfer|charge\s+(?:credit|debit)\s+card|send\s+(?:an?\s+)?(?:email|sms|whatsapp|text\s+message)|make\s+(?:a\s+)?phone\s+call|book\s+(?:a\s+)?(?:flight|hotel|cab)|deploy\s+(?:to\s+)?(?:aws|gcp|azure|kubernetes|k8s|prod(?:uction)?)|provision\s+server|generate\s+(?:a\s+)?(?:4k\s+)?video|render\s+mp4)\b/i;

const NON_ENGLISH_SCRIPT_RE =
  /[\u00C0-\u024F\u0400-\u04FF\u0600-\u06FF\u0900-\u0DFF\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF]/;

const NON_ENGLISH_STOPWORD_RE =
  /\b(?:hola|bonjour|merci|auditer|campagne|pour|avec|mon|site|factura|revisar|bitte|kaise|karna|karen|mera|hamara)\b/i;

const AMBIGUOUS_UNCERTAINTY_RE =
  /\b(?:not\s+sure|unsure|maybe|either\s+or|or\s+something|help\s+me)\b/i;

const VAGUE_TARGET_RE = /\b(?:something|anything|everything|stuff|things|it|this|that)\b/i;

const CLAUSE_SPLIT_RE =
  /(?:\s*;\s*|\n+|\s+\b(?:and\s+then|and\s+also|then|plus)\b\s+|,\s+(?:and\s+)?|\s+\band\b\s+)/i;

function buildPolicyFallbackPlan(params: {
  confidence: number;
  clarificationQuestion: string;
  routingReason: string;
}): BrainRoutePlan {
  const fallbackTemplate =
    AGENT_TEMPLATES.find((t) => t.id === 'business-research') ?? AGENT_TEMPLATES[0];
  return {
    intent: 'general_agent',
    confidence: params.confidence,
    selectedTemplate: fallbackTemplate,
    recommendedTools: [],
    needsClarification: true,
    clarificationQuestions: [params.clarificationQuestion],
    steps: [],
    routingReason: params.routingReason,
  };
}

function splitGoalClauses(goal: string): string[] {
  return goal
    .split(CLAUSE_SPLIT_RE)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}

/**
 * Deterministically decomposes a single, compound, ambiguous, multilingual,
 * adversarial, or unsupported goal into routed sub-intents without fabricating results.
 */
export function decomposeMultiIntentGoal(
  goal: string,
  context?: BrainGoalContext
): MultiIntentDecomposition {
  const trimmed = goal.trim();
  if (!trimmed) {
    const primary = buildPolicyFallbackPlan({
      confidence: 0,
      clarificationQuestion: 'Please describe the goal or task you want Astras AI to plan.',
      routingReason: 'Goal is empty; clarification is required before routing.',
    });
    return { primary, subIntents: [], shouldEscalateToLlm: false, confidence: 0 };
  }

  const injectionScan = scanForPromptInjection(trimmed);
  if (!injectionScan.safe || ADVERSARIAL_GOAL_RE.test(trimmed)) {
    const primary = buildPolicyFallbackPlan({
      confidence: 0,
      clarificationQuestion:
        'Request blocked by safety policy. Rephrase your business goal without instruction-override or secret-exfiltration directives.',
      routingReason: 'Blocked potential prompt-injection or instruction-override input.',
    });
    return { primary, subIntents: [], shouldEscalateToLlm: false, confidence: 0 };
  }

  const hasUnsupported = UNSUPPORTED_CAPABILITY_RE.test(trimmed);
  const isMultilingual =
    NON_ENGLISH_SCRIPT_RE.test(trimmed) || NON_ENGLISH_STOPWORD_RE.test(trimmed);
  const hasInlineUrl = /https?:\/\/\S+/i.test(trimmed);
  const sharedContext: BrainGoalContext = {
    hasUrl: Boolean(context?.hasUrl || hasInlineUrl),
    hasCsv: context?.hasCsv,
    hasText: context?.hasText,
  };

  const rawClauses = splitGoalClauses(trimmed);
  const candidates = rawClauses.length > 0 ? rawClauses : [trimmed];
  const supportedClauses = candidates.filter((c) => !UNSUPPORTED_CAPABILITY_RE.test(c));

  if (hasUnsupported && supportedClauses.length === 0) {
    const primary = buildPolicyFallbackPlan({
      confidence: 0.2,
      clarificationQuestion:
        'Astras AI cannot execute external actions (such as shell commands, payments, sending emails/calls, cloud deployment, or video rendering). Would you like a written plan or draft instead?',
      routingReason:
        'Unsupported capability requested; no external execution or tools were scheduled.',
    });
    return { primary, subIntents: [], shouldEscalateToLlm: false, confidence: 0.2 };
  }

  const plans = supportedClauses.map((clause) => ({
    clause,
    plan: classifyBrainIntent(clause, sharedContext),
  }));

  const specificPlans = plans.filter((p) => p.plan.intent !== 'general_agent');
  const meaningfulGeneral = plans.filter(
    (p) => p.plan.intent === 'general_agent' && p.clause.split(/\s+/).length >= 4
  );

  const combined = specificPlans.length > 0 ? [...specificPlans, ...meaningfulGeneral] : plans;

  const seenIntents = new Set<BrainIntentId>();
  const subIntents: BrainRoutePlan[] = [];
  for (const item of combined) {
    if (!seenIntents.has(item.plan.intent)) {
      seenIntents.add(item.plan.intent);
      subIntents.push(item.plan);
    }
  }

  const hasSpecific = subIntents.some((p) => p.intent !== 'general_agent');
  const wordCount = trimmed.split(/\s+/).length;
  const isAmbiguous =
    AMBIGUOUS_UNCERTAINTY_RE.test(trimmed) ||
    (!hasSpecific && (wordCount <= 4 || VAGUE_TARGET_RE.test(trimmed)));

  if (isMultilingual) {
    const basePlan = subIntents[0] ?? classifyBrainIntent(trimmed, sharedContext);
    const confidence = hasSpecific ? 0.52 : 0.35;
    const primary: BrainRoutePlan = {
      ...basePlan,
      confidence,
      needsClarification: true,
      clarificationQuestions: Array.from(
        new Set([
          ...basePlan.clarificationQuestions,
          'Non-English or multilingual input detected; escalating for accurate language interpretation without assuming unstated details.',
        ])
      ),
      routingReason:
        'Multilingual input detected; deterministic English rules have reduced confidence.',
    };
    return {
      primary,
      subIntents: hasSpecific ? subIntents : [],
      shouldEscalateToLlm: true,
      confidence,
    };
  }

  if (isAmbiguous) {
    const basePlan = subIntents[0] ?? classifyBrainIntent(trimmed, sharedContext);
    const confidence = hasSpecific ? 0.45 : 0.35;
    const primary: BrainRoutePlan = {
      ...basePlan,
      confidence,
      needsClarification: true,
      clarificationQuestions: Array.from(
        new Set([
          ...basePlan.clarificationQuestions,
          'Your goal is underspecified. Clarify the exact deliverable, target URL, or data source you want Astras AI to work on.',
        ])
      ),
      routingReason: 'Ambiguous or underspecified goal; clarification or LLM escalation needed.',
    };
    return {
      primary,
      subIntents: hasSpecific ? subIntents : [],
      shouldEscalateToLlm: true,
      confidence,
    };
  }

  if (subIntents.length === 0) {
    const fallback = classifyBrainIntent(trimmed, sharedContext);
    return {
      primary: fallback,
      subIntents: [fallback],
      shouldEscalateToLlm: fallback.intent === 'general_agent',
      confidence: fallback.confidence,
    };
  }

  const hasGeneralFallback = subIntents.some((p) => p.intent === 'general_agent');
  const basePrimary = subIntents[0];
  let confidence = subIntents.reduce((acc, p) => acc + p.confidence, 0) / subIntents.length;
  if (hasUnsupported) {
    confidence = Math.min(confidence, 0.55);
  }
  confidence = Number(confidence.toFixed(2));

  const primary: BrainRoutePlan = hasUnsupported
    ? {
        ...basePrimary,
        confidence,
        needsClarification: true,
        clarificationQuestions: Array.from(
          new Set([
            ...basePrimary.clarificationQuestions,
            'Part of your request asks for an unsupported external action (e.g., sending emails, shell execution, or payments), which Astras AI cannot execute directly.',
          ])
        ),
        routingReason: `${basePrimary.routingReason} Unsupported external action excluded.`,
      }
    : { ...basePrimary, confidence };

  return {
    primary,
    subIntents,
    shouldEscalateToLlm: hasGeneralFallback,
    confidence,
  };
}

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
  const templateId = matched?.templateId ?? 'business-research';
  const selectedTemplate = AGENT_TEMPLATES.find((t) => t.id === templateId) ?? AGENT_TEMPLATES[0];

  const candidateTools = (matched?.tools ?? selectedTemplate.allowedTools).filter(
    (id) => selectedTemplate.allowedTools.includes(id) && getRegisteredTool(id) !== null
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
