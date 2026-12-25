import { z } from 'zod';
import type { AgentCardType } from '@/lib/agent/types';

export const markdownCardSchema = z.object({
  content: z.string().max(16_000),
});

export const missingFieldsCardSchema = z.object({
  targetSkill: z.string().max(40),
  message: z.string().max(500),
  fields: z
    .array(
      z.object({
        name: z.string().max(40),
        label: z.string().max(80),
        placeholder: z.string().max(120),
        required: z.boolean(),
        inputType: z.enum(['text', 'url', 'textarea']),
      })
    )
    .max(6),
  studioHref: z.string().max(120).optional(),
});

export const urlSummaryCardSchema = z.object({
  url: z.string().max(300),
  title: z.string().max(200),
  metaDescription: z.string().max(400),
  headings: z.array(z.string().max(160)).max(15),
  navItems: z.array(z.string().max(60)).max(12),
  colorHints: z.array(z.string().max(20)).max(8),
});

export const websitePreviewCardSchema = z.object({
  businessName: z.string().max(100),
  industry: z.string().max(80),
  html: z.string().max(250_000),
  referenceNote: z.string().max(300).optional(),
});

export const seoScorecardSchema = z.object({
  url: z.string().max(300),
  totalScore: z.number().min(0).max(100),
  grade: z.enum(['A', 'B', 'C', 'D', 'F']),
  title: z.string().max(200),
  metaDescription: z.string().max(400),
  wordCount: z.number().int().min(0),
  checks: z
    .array(
      z.object({
        id: z.string().max(40),
        label: z.string().max(100),
        status: z.enum(['pass', 'warn', 'fail']),
        score: z.number().min(0),
        maxScore: z.number().min(1),
        detail: z.string().max(240),
      })
    )
    .max(20),
  topFixes: z.array(z.string().max(240)).max(10),
});

export const docDocumentSchema = z.object({
  title: z.string().trim().min(1).max(140),
  subtitle: z.string().trim().max(240).optional(),
  sections: z
    .array(
      z.object({
        heading: z.string().trim().min(1).max(140),
        paragraphs: z.array(z.string().max(2000)).max(20),
        bullets: z.array(z.string().max(500)).max(40),
        table: z
          .object({
            headers: z.array(z.string().max(120)).min(1).max(20),
            rows: z.array(z.array(z.string().max(500)).max(20)).max(300),
          })
          .optional(),
      })
    )
    .min(1)
    .max(40),
});

export const claimEvidenceCardSchema = z.object({
  sourceLabel: z.string().max(120),
  inputCharCount: z.number().int().min(0),
  claims: z
    .array(
      z.object({
        quote: z.string().max(600),
        category: z.enum(['statistic', 'date_event', 'attribution', 'policy_claim', 'assertion']),
        checkable: z.boolean(),
        verificationLinks: z
          .array(z.object({ label: z.string().max(80), url: z.string().url().max(400) }))
          .max(5),
        signals: z.array(z.string().max(160)).max(6),
      })
    )
    .max(20),
  disclaimer: z.string().max(400),
});

export const imageCardSchema = z.object({
  dataUrl: z.string().max(4_000_000),
  prompt: z.string().max(600),
  usedPrompt: z.string().max(800),
  width: z.number().int().min(256).max(2048),
  height: z.number().int().min(256).max(2048),
  studioHref: z.string().max(120).optional(),
});

const CARD_SCHEMAS: Record<AgentCardType, z.ZodTypeAny> = {
  markdown: markdownCardSchema,
  missing_fields: missingFieldsCardSchema,
  url_summary: urlSummaryCardSchema,
  website_preview: websitePreviewCardSchema,
  seo_scorecard: seoScorecardSchema,
  audit_report: z.record(z.string(), z.unknown()),
  doc_preview: docDocumentSchema,
  claim_evidence: claimEvidenceCardSchema,
  image_card: imageCardSchema,
};

export function validateCardPayload(
  cardType: AgentCardType,
  payload: unknown
): { ok: true; data: Record<string, unknown> } | { ok: false } {
  const schema = CARD_SCHEMAS[cardType];
  const result = schema.safeParse(payload);
  if (!result.success) return { ok: false };
  return { ok: true, data: result.data as Record<string, unknown> };
}

export const agentRunRequestSchema = z.object({
  message: z.string().trim().min(1).max(4000),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().max(2000),
      })
    )
    .max(10)
    .optional(),
  skillId: z
    .enum([
      'chat',
      'fetch_url',
      'website_builder',
      'seo_snapshot',
      'invoice_auditor',
      'doc_studio',
      'brand_snapshot',
      'claim_evidence',
      'voice_studio',
      'rag_sandbox',
    ])
    .optional(),
  params: z.record(z.string(), z.string().max(2000)).optional(),
  consentFreeTierAi: z.boolean().optional().default(false),
});
