import { retrieveChunksForQuery, type RagChunk } from '@/lib/agent/skills/ragEngine';

export interface GoldenEvalCase {
  id: string;
  question: string;
  expectedTerms: string[];
}

export interface EvalCaseOutcome {
  id: string;
  question: string;
  hit: boolean;
  recallScore: number;
  reciprocalRank: number;
  ndcgAtK: number;
  contextPrecision: number;
  matchedTerms: string[];
  missingTerms: string[];
  topSourceLabel: string;
  mode: string;
}

export interface EvalSuiteReport {
  totalCases: number;
  hits: number;
  hitRatePercent: number;
  avgRecallPercent: number;
  mrr: number;
  avgNdcgAtK: number;
  avgContextPrecision: number;
  outcomes: EvalCaseOutcome[];
}

function round4(n: number): number {
  return Math.round(n * 10_000) / 10_000;
}

function chunkMatchesExpected(text: string, expected: readonly string[]): number {
  if (expected.length === 0) return 1;
  const lower = text.toLowerCase();
  const matched = expected.filter((term) => lower.includes(term)).length;
  return matched / expected.length;
}

function computeDcg(gains: readonly number[]): number {
  let dcg = 0;
  for (let i = 0; i < gains.length; i++) {
    dcg += gains[i] / Math.log2(i + 2);
  }
  return dcg;
}

/**
 * Deterministic Golden QA evaluation runner:
 * Hit Rate@k, Expected-Term Recall, MRR, nDCG@k, and Context Precision.
 * Zero LLM cost, runs identically in CI tests and the Enterprise Eval & Trust panel.
 */
export function runGoldenEvaluation(
  chunks: RagChunk[],
  cases: GoldenEvalCase[],
  topK = 5
): EvalSuiteReport {
  if (cases.length === 0) {
    return {
      totalCases: 0,
      hits: 0,
      hitRatePercent: 0,
      avgRecallPercent: 0,
      mrr: 0,
      avgNdcgAtK: 0,
      avgContextPrecision: 0,
      outcomes: [],
    };
  }

  const outcomes: EvalCaseOutcome[] = cases.map((tc) => {
    const retrieval = retrieveChunksForQuery(chunks, tc.question, topK);
    const contextText = retrieval.chunks
      .map((c) => c.text)
      .join('\n')
      .toLowerCase();
    const expected = tc.expectedTerms.map((t) => t.trim().toLowerCase()).filter(Boolean);
    const matched = expected.filter((term) => contextText.includes(term));
    const missing = expected.filter((term) => !contextText.includes(term));
    const recallScore =
      expected.length === 0
        ? retrieval.chunks.length > 0
          ? 100
          : 0
        : Math.round((matched.length / expected.length) * 100);
    const hit = recallScore >= 50 || (expected.length === 0 && retrieval.chunks.length > 0);

    // Per-chunk graded relevance (0..1) for MRR, nDCG@k, and Context Precision
    const gains = retrieval.chunks.map((c) => chunkMatchesExpected(c.text, expected));
    const firstRelevantIdx = gains.findIndex((g) => g >= 0.5);
    const reciprocalRank = firstRelevantIdx >= 0 ? round4(1 / (firstRelevantIdx + 1)) : 0;

    const dcg = computeDcg(gains);
    const idealGains = gains.slice().sort((a, b) => b - a);
    const idcg = computeDcg(idealGains);
    const ndcgAtK = idcg > 0 ? round4(dcg / idcg) : 0;

    const relevantChunkCount = gains.filter((g) => g >= 0.5).length;
    const contextPrecision =
      retrieval.chunks.length > 0 ? round4(relevantChunkCount / retrieval.chunks.length) : 0;

    return {
      id: tc.id,
      question: tc.question,
      hit,
      recallScore,
      reciprocalRank,
      ndcgAtK,
      contextPrecision,
      matchedTerms: matched,
      missingTerms: missing,
      topSourceLabel: retrieval.chunks[0]?.label ?? 'None',
      mode: retrieval.mode,
    };
  });

  const n = outcomes.length;
  const hits = outcomes.filter((o) => o.hit).length;
  return {
    totalCases: n,
    hits,
    hitRatePercent: Math.round((hits / n) * 100),
    avgRecallPercent: Math.round(outcomes.reduce((s, o) => s + o.recallScore, 0) / n),
    mrr: round4(outcomes.reduce((s, o) => s + o.reciprocalRank, 0) / n),
    avgNdcgAtK: round4(outcomes.reduce((s, o) => s + o.ndcgAtK, 0) / n),
    avgContextPrecision: round4(outcomes.reduce((s, o) => s + o.contextPrecision, 0) / n),
    outcomes,
  };
}
