import { describe, expect, it } from 'vitest';
import { runAgenticRetrieval } from '@/lib/agent/rag/agenticRag';
import { verifyAnswerClaimLevel } from '@/lib/agent/rag/citationVerifier';
import { enrichChunksWithContext, toSearchableChunks } from '@/lib/agent/rag/contextualRetrieval';
import { retrieveChunksForQuery, type RagChunk } from '@/lib/agent/skills/ragEngine';

describe('Track 2 — Contextual Retrieval (#53), Claim-Level Verification & Agentic RAG (#58)', () => {
  const multiSectionCorpus: RagChunk[] = [
    {
      id: 1,
      label: 'q3-report.md',
      text: '# Q3 FY26 Cloud Platform\nOverview of subscription growth across enterprise accounts.',
    },
    {
      id: 2,
      label: 'q3-report.md',
      text: 'Revenue grew 14% YoY and churn dropped to 2.1% across all active tiers.',
    },
    {
      id: 3,
      label: 'q3-report.md',
      text: '# Q3 FY26 Mobile Services\nOverview of agency mobile app delivery metrics.',
    },
    {
      id: 4,
      label: 'q3-report.md',
      text: 'Revenue grew 8% YoY and churn dropped to 4.5% across agency retainers.',
    },
    {
      id: 5,
      label: 'pricing.md',
      heading: 'Plans',
      text: 'Starter Website costs ₹15,000 with 2 weeks delivery. Enterprise Custom Platform costs ₹95,000 with 6 weeks delivery.',
    },
  ];

  it('improves lost-context retrieval via deterministic heading-path Contextual Retrieval', () => {
    const query = 'Cloud Platform Q3 FY26 revenue growth churn';
    const baseline = retrieveChunksForQuery(multiSectionCorpus, query, 2);
    const contextual = enrichChunksWithContext(multiSectionCorpus);
    const { searchChunks } = toSearchableChunks(contextual);
    const enriched = retrieveChunksForQuery(searchChunks, query, 2);

    // Chunk #2 contains the exact answer ("Revenue grew 14% YoY and churn dropped to 2.1%")
    // WITHOUT repeating "Cloud Platform" or "Q3 FY26". Contextual prefix restores it!
    const baselineRank2 = baseline.chunks.findIndex((c) => c.id === 2);
    const enrichedRank2 = enriched.chunks.findIndex((c) => c.id === 2);
    console.log(
      `[TRACK2-CONTEXTUAL] baselineRankOfChunk2=${baselineRank2} enrichedRankOfChunk2=${enrichedRank2} prefix="${contextual[1].contextPrefix}"`
    );
    expect(contextual[1].contextPrefix).toContain('Q3 FY26 Cloud Platform');
    expect(enrichedRank2).toBeGreaterThanOrEqual(0);
    expect(enrichedRank2).toBeLessThan(baselineRank2 === -1 ? 99 : baselineRank2 + 1);
    // Display text stays clean (not polluted with [Context: ...] prefix)
    expect(contextual[1].text).not.toContain('[Context:');
  });

  it('detects cross-source misattribution and unsupported claims at sentence/claim level', () => {
    const sources = [
      { id: 1, text: 'Starter Website costs ₹15,000 and launches in 2 weeks.' },
      { id: 2, text: 'Enterprise Custom Platform costs ₹95,000 and launches in 6 weeks.' },
    ];
    const answer = [
      'Starter Website costs ₹15,000 and launches in 2 weeks [Source #1].',
      'Starter Website costs ₹95,000 and launches in 2 weeks [Source #1].',
      'Refunds take 45 days in every case [Source #9].',
      'This summary has no inline citation reference attached at all.',
    ].join(' ');

    const report = verifyAnswerClaimLevel(answer, sources);
    expect(report.totalClaims).toBe(4);
    expect(report.claims[0].status).toBe('supported');
    // ₹95,000 exists in Source #2, NOT Source #1 — claim-level verifier catches the misattribution!
    expect(report.claims[1].status).toBe('unsupported');
    expect(report.claims[1].reasons.some((r) => r.includes('₹95,000'))).toBe(true);
    // Source #9 does not exist
    expect(report.claims[2].status).toBe('unsupported');
    expect(report.claims[2].invalidSourceIds).toContain(9);
    // Uncited claim tracked separately
    expect(report.claims[3].status).toBe('uncited');
    expect(report.uncitedClaimCount).toBe(1);
    expect(report.unsupportedClaimCount).toBe(2);
  });

  it('runs bounded multi-hop Agentic RAG decomposition and abstains when evidence is missing', () => {
    const cmp = runAgenticRetrieval(
      multiSectionCorpus,
      'Compare Cloud Platform and Mobile Services',
      { maxHops: 3, topK: 4 }
    );
    expect(cmp.sufficient).toBe(true);
    expect(cmp.totalHops).toBeGreaterThanOrEqual(2);
    expect(cmp.hops.some((h) => h.strategy === 'subquery_decomposition')).toBe(true);
    expect(cmp.chunks.some((c) => c.id === 1 || c.id === 2)).toBe(true);
    expect(cmp.chunks.some((c) => c.id === 3 || c.id === 4)).toBe(true);
    // Restored display text stays clean
    expect(cmp.chunks.every((c) => !c.text.includes('[Context:'))).toBe(true);

    // Unanswerable question must honestly abstain within <= 3 hops
    const missing = runAgenticRetrieval(
      multiSectionCorpus,
      'What is the quantum encryption license key for Antarctica Mars base?',
      { maxHops: 3, topK: 4, minScore: 30 }
    );
    expect(missing.totalHops).toBeLessThanOrEqual(3);
    expect(missing.sufficient).toBe(false);
    expect(missing.abstentionReason).toBeTruthy();
  });
});
