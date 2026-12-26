import type { AgentSkillId } from '@/types';

export type AgentCardType =
  | 'markdown'
  | 'missing_fields'
  | 'url_summary'
  | 'website_preview'
  | 'seo_scorecard'
  | 'audit_report'
  | 'doc_preview'
  | 'claim_evidence'
  | 'image_card';

export interface AgentTraceStep {
  step: string;
  status: 'ok' | 'skipped' | 'fallback' | 'error';
  detail?: string;
  latencyMs?: number;
}

export interface AgentSkillMeta {
  id: AgentSkillId;
  name: string;
  shortDesc: string;
  slashCommand: string;
  studioHref: string;
  modelFreeMode: boolean;
  usesModel: boolean;
  requiresAuth: boolean;
  requiresConsent: boolean;
  defaultEnabled: boolean;
  freeDailyLimit: number;
  proDailyLimit: number;
  phase: 'live' | 'release-1' | 'release-2' | 'release-3';
}

export interface AgentRunMeta {
  provider: string;
  cached: boolean;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  policyStatus: 'passed' | 'warning';
  policyFlags: string[];
  studioHref?: string;
  sampleDisclaimer?: string;
}

export interface AgentRunResponse {
  requestId: string;
  skillId: AgentSkillId;
  cardType: AgentCardType;
  data: Record<string, unknown>;
  trace: AgentTraceStep[];
  meta: AgentRunMeta;
}

export interface DocTable {
  headers: string[];
  rows: string[][];
}

export interface DocSection {
  heading: string;
  paragraphs: string[];
  bullets: string[];
  table?: DocTable;
}

export interface DocDocument {
  title: string;
  subtitle?: string;
  sections: DocSection[];
}

export interface SeoCheckItem {
  id: string;
  label: string;
  status: 'pass' | 'warn' | 'fail';
  score: number;
  maxScore: number;
  detail: string;
}

export interface SeoSnapshotResult {
  url: string;
  totalScore: number;
  grade: 'A' | 'B' | 'C' | 'D' | 'F';
  title: string;
  metaDescription: string;
  wordCount: number;
  checks: SeoCheckItem[];
  topFixes: string[];
}

export interface BrandMentionSample {
  provider: string;
  modelNote: string;
  prompt: string;
  mentioned: boolean;
  sentiment: 'positive' | 'neutral' | 'absent';
  excerpt: string;
}

export interface InvoiceLineItem {
  date: string;
  vendor: string;
  description: string;
  amount: number;
  currency: string;
  invoiceNo?: string;
}

export interface InvoiceAuditFinding {
  kind: 'duplicate' | 'price_spike' | 'recurring' | 'missing_field';
  severity: 'high' | 'medium' | 'low';
  vendor: string;
  amount: number;
  currency: string;
  reason: string;
  rowIndex: number;
}

export interface InvoiceAuditResult {
  rowCount: number;
  currency: string;
  totalAmount: number;
  flaggedAmount: number;
  currencyTotals?: Record<string, number>;
  flaggedByCurrency?: Record<string, number>;
  mixedCurrencies?: boolean;
  duplicateCount: number;
  spikeCount: number;
  recurringVendors: Array<{ vendor: string; count: number; estimatedAnnual: number }>;
  findings: InvoiceAuditFinding[];
  claimEmailDraft: string;
}

export interface ClaimEvidenceItem {
  quote: string;
  category: 'statistic' | 'date_event' | 'attribution' | 'policy_claim' | 'assertion';
  checkable: boolean;
  verificationLinks: Array<{ label: string; url: string }>;
  signals: string[];
}

export interface ClaimEvidenceResult {
  sourceLabel: string;
  inputCharCount: number;
  claims: ClaimEvidenceItem[];
  disclaimer: string;
}
