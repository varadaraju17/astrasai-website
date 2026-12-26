import { z } from 'zod';
import { buildClaimEvidenceKit } from '@/lib/agent/skills/claimEvidence';
import { analyzeTechnicalSeo } from '@/lib/agent/skills/seoChecks';
import { auditInvoiceLineItems, extractLineItemsFromCsv } from '@/lib/agent/skills/invoiceAudit';
import { chunkKnowledgeText, retrieveTopChunks } from '@/lib/agent/skills/ragEngine';
import type { AstrasToolDefinition } from '@/lib/agent/tools/types';

export const auditSeoTool: AstrasToolDefinition = {
  id: 'audit_seo_html',
  title: 'Technical SEO Analyzer',
  description:
    'Deterministic zero-token technical SEO audit over supplied static HTML (title, meta, headings, canonical, alt ratio, JSON-LD).',
  costTier: 'zero',
  sideEffect: 'read',
  requiresAuth: false,
  requiresApproval: false,
  exposeOverMcp: true,
  inputSchema: z.object({
    url: z.string().url().max(500),
    html: z.string().min(1).max(200_000),
  }),
  async execute(input) {
    const parsed = input as { url: string; html: string };
    const result = analyzeTechnicalSeo(parsed.html, parsed.url);
    return { ok: true, data: result, tokensUsed: 0 };
  },
};

export const verifyClaimsTool: AstrasToolDefinition = {
  id: 'extract_claim_evidence',
  title: 'Claim Evidence Extractor',
  description:
    'Extracts verbatim checkable quotes and independent fact-check search links from text without issuing automated truth verdicts.',
  costTier: 'zero',
  sideEffect: 'read',
  requiresAuth: false,
  requiresApproval: false,
  exposeOverMcp: true,
  inputSchema: z.object({
    text: z.string().min(18).max(20_000),
    sourceLabel: z.string().max(100).optional(),
  }),
  async execute(input) {
    const parsed = input as { text: string; sourceLabel?: string };
    const result = buildClaimEvidenceKit(parsed.text, parsed.sourceLabel);
    return { ok: true, data: result, tokensUsed: 0 };
  },
};

export const auditInvoiceCsvTool: AstrasToolDefinition = {
  id: 'audit_invoice_csv',
  title: 'Invoice & Spend Auditor',
  description:
    'Deterministic RFC-4180 CSV parser and duplicate/price-spike detector for expense reviews (zero LLM tokens).',
  costTier: 'zero',
  sideEffect: 'read',
  requiresAuth: false,
  requiresApproval: false,
  exposeOverMcp: true,
  inputSchema: z.object({
    csvText: z.string().min(5).max(250_000),
    defaultCurrency: z.enum(['INR', 'USD']).optional().default('INR'),
  }),
  async execute(input) {
    const parsed = input as { csvText: string; defaultCurrency: 'INR' | 'USD' };
    const extracted = extractLineItemsFromCsv(parsed.csvText, parsed.defaultCurrency);
    if (extracted.error) {
      return { ok: false, error: extracted.error, tokensUsed: 0 };
    }
    const audit = auditInvoiceLineItems(extracted.items);
    return {
      ok: true,
      data: audit,
      tokensUsed: 0,
      truncated: extracted.truncated,
    };
  },
};

export const searchLocalTextTool: AstrasToolDefinition = {
  id: 'search_supplied_text',
  title: 'Local BM25 Chunk Retriever',
  description:
    'Chunks supplied text and returns top BM25-ranked passages with chunk IDs for grounded citation (zero LLM tokens).',
  costTier: 'zero',
  sideEffect: 'read',
  requiresAuth: false,
  requiresApproval: false,
  exposeOverMcp: true,
  inputSchema: z.object({
    query: z.string().min(2).max(500),
    documentText: z.string().min(10).max(120_000),
    topK: z.number().int().min(1).max(8).optional().default(4),
  }),
  async execute(input) {
    const parsed = input as { query: string; documentText: string; topK: number };
    const chunks = chunkKnowledgeText(parsed.documentText);
    const hits = retrieveTopChunks(chunks, parsed.query, parsed.topK);
    return { ok: true, data: { chunkCount: chunks.length, hits }, tokensUsed: 0 };
  },
};

export const ZERO_COST_TOOLS: readonly AstrasToolDefinition[] = [
  auditSeoTool,
  verifyClaimsTool,
  auditInvoiceCsvTool,
  searchLocalTextTool,
];
