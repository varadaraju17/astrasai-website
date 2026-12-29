import { describe, expect, it } from 'vitest';
import { verifyAnswerCitations } from '@/lib/agent/rag/citationVerifier';
import { detectInsufficientEvidence, runGoldenEvaluation } from '@/lib/agent/rag/evalRunner';
import type { RagChunk } from '@/lib/agent/skills/ragEngine';
import { measureTokenSavings } from '@/lib/ai/routingProfiles';
import { decomposeMultiIntentGoal } from '@/lib/v4/brain';

const corpus: RagChunk[] = [
  { id: 1, label: 'Returns', text: 'Returns require a request within 14 days after delivery.' },
  { id: 2, label: 'Support', text: 'Support answers setup questions within 2 business days.' },
  { id: 3, label: 'Plan pricing', text: 'The Studio plan costs INR 1,250 per month.' },
  { id: 4, label: 'Storage limit', text: 'Each project can store 8 GB of files.' },
  { id: 5, label: 'Renewal policy', text: 'Renewal notice is sent 45 days before expiry.' },
  { id: 6, label: 'Discount', text: 'The annual subscription receives a 12.5% discount.' },
];

describe('V4.2 offline quality benchmark', () => {
  it('scores a new synthetic retrieval set and reports abstention separately', () => {
    const report = runGoldenEvaluation(
      corpus,
      [
        {
          id: 'ret',
          question: 'What is the returns window after delivery?',
          expectedTerms: ['14 days'],
        },
        {
          id: 'sup',
          question: 'When does support answer setup questions?',
          expectedTerms: ['2 business days'],
        },
        {
          id: 'plan',
          question: 'How much does the Studio plan cost monthly?',
          expectedTerms: ['INR 1,250'],
        },
        { id: 'store', question: 'What is the project storage limit?', expectedTerms: ['8 GB'] },
        {
          id: 'renew',
          question: 'When is the renewal notice sent before expiry?',
          expectedTerms: ['45 days'],
        },
        {
          id: 'disc',
          question: 'What is the annual subscription discount?',
          expectedTerms: ['12.5%'],
        },
      ],
      3
    );
    const abstentionCases = [[], [{ score: 100, text: ' ' }], [{ score: 2, text: 'Public notes' }]];
    expect(report.scoredCases).toBe(6);
    expect(report.hits).toBe(6);
    expect(report.mrr).toBeGreaterThanOrEqual(0.85);
    expect(abstentionCases.every((chunks) => !detectInsufficientEvidence(chunks).sufficient)).toBe(
      true
    );

    if (process.env.ASTRAS_REPORT_OFFLINE_EVAL === '1') {
      console.info(
        JSON.stringify({
          scoredCases: report.scoredCases,
          hits: report.hits,
          mrr: report.mrr,
          ndcgAt3: report.avgNdcgAtK,
          contextPrecision: report.avgContextPrecision,
          abstentionCases: abstentionCases.length,
          providerCalls: 0,
        })
      );
    }
  });

  it('uses selected sources for quantity validation and keeps unmeasured quality unverified', () => {
    const correct = verifyAnswerCitations(
      'The Studio plan costs ₹1,250 per month [Source #3].',
      corpus
    );
    const incorrect = verifyAnswerCitations(
      'The Studio plan costs $1,250 per month [Source #3].',
      corpus
    );
    expect(correct.unsupportedClaims).toEqual([]);
    expect(incorrect.unsupportedClaims.length).toBeGreaterThan(0);
    expect(measureTokenSavings({ baselineTokens: 1_200, optimizedTokens: 600 })).toMatchObject({
      effectiveOptimization: false,
      actualCostUsd: null,
      status: 'quality_unverified',
    });
  });

  it('selects the registered specialist for four intents without model calls', () => {
    const examples = [
      ['Run an SEO audit on https://example.com', 'seo-research-assistant'],
      ['Check the invoice CSV for duplicate expenses', 'document-analysis'],
      ['Answer a knowledge base question about shipping', 'knowledge-base-assistant'],
      ['Draft a sales proposal for a regional distributor', 'export-sales-assistant'],
    ];
    for (const [goal, templateId] of examples) {
      const plan = decomposeMultiIntentGoal(goal, { hasCsv: true, hasText: true });
      expect(plan.primary.selectedTemplate.id).toBe(templateId);
      expect(plan.shouldEscalateToLlm).toBe(false);
    }
  });
});
