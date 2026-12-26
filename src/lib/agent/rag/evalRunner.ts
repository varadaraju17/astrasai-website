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
  outcomes: EvalCaseOutcome[];
}

/**
 * Deterministic Golden QA evaluation runner (Hit Rate@5 + Expected-Term Recall).
 * Zero LLM cost, runs identically in CI tests and the Enterprise Eval & Trust panel.
 */
export function runGoldenEvaluation(
  chunks: RagChunk[],
  cases: GoldenEvalCase[],
  topK = 5
): EvalSuiteReport {
  if (cases.length === 0) {
    return { totalCases: 0, hits: 0, hitRatePercent: 0, avgRecallPercent: 0, outcomes: [] };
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

    return {
      id: tc.id,
      question: tc.question,
      hit,
      recallScore,
      matchedTerms: matched,
      missingTerms: missing,
      topSourceLabel: retrieval.chunks[0]?.label ?? 'None',
      mode: retrieval.mode,
    };
  });

  const hits = outcomes.filter((o) => o.hit).length;
  const hitRatePercent = Math.round((hits / outcomes.length) * 100);
  const avgRecallPercent = Math.round(
    outcomes.reduce((s, o) => s + o.recallScore, 0) / outcomes.length
  );

  return {
    totalCases: outcomes.length,
    hits,
    hitRatePercent,
    avgRecallPercent,
    outcomes,
  };
}
