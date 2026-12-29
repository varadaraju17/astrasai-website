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
  skipped?: boolean;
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
  scoredCases: number;
  skippedCases: number;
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

function normalizeEvalText(text: string): string {
  return text.trim().toLowerCase().replace(/\s+/g, ' ');
}

function expectedTermPattern(term: string): RegExp {
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const word = String.raw`[\p{L}\p{N}_]`;
  const start = /^[\p{L}\p{N}_]/u.test(term) ? `(?<!${word})` : '';
  const end = /[\p{L}\p{N}_]$/u.test(term) ? `(?!${word})` : '';
  const numberStart = /^\d/.test(term) ? String.raw`(?<!\d[.,])` : '';
  const numberEnd = /\d$/.test(term) ? String.raw`(?![.,]\d)` : '';
  return new RegExp(`${start}${numberStart}${escaped}${numberEnd}${end}`, 'u');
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
      scoredCases: 0,
      skippedCases: 0,
      hits: 0,
      hitRatePercent: 0,
      avgRecallPercent: 0,
      mrr: 0,
      avgNdcgAtK: 0,
      avgContextPrecision: 0,
      outcomes: [],
    };
  }

  const safeTopK = Number.isFinite(topK) ? Math.max(1, Math.floor(topK)) : 5;
  const outcomes: EvalCaseOutcome[] = cases.map((tc) => {
    const retrieval = retrieveChunksForQuery(chunks, tc.question, safeTopK);
    const expected = [...new Set(tc.expectedTerms.map(normalizeEvalText).filter(Boolean))];
    if (expected.length === 0) {
      return {
        id: tc.id,
        question: tc.question,
        hit: false,
        skipped: true,
        recallScore: 0,
        reciprocalRank: 0,
        ndcgAtK: 0,
        contextPrecision: 0,
        matchedTerms: [],
        missingTerms: [],
        topSourceLabel: retrieval.chunks[0]?.label ?? 'None',
        mode: retrieval.mode,
      };
    }

    const patterns = expected.map(expectedTermPattern);
    const matchingTerms = (text: string) => {
      const normalized = normalizeEvalText(text);
      return expected.filter((_, index) => patterns[index].test(normalized));
    };
    const retrievedMatches = retrieval.chunks.map((chunk) => matchingTerms(chunk.text));
    const coveredTerms = new Set(retrievedMatches.flat());
    const matched = expected.filter((term) => coveredTerms.has(term));
    const missing = expected.filter((term) => !coveredTerms.has(term));
    const recall = matched.length / expected.length;
    const recallScore = Math.round(recall * 100);
    const hit = recall >= 0.5;

    // Per-chunk graded relevance (0..1) for MRR, corpus-level nDCG@k, and Context Precision
    const gains = retrievedMatches.map((terms) => terms.length / expected.length);
    const firstRelevantIdx = gains.findIndex((g) => g >= 0.5);
    const reciprocalRank = firstRelevantIdx >= 0 ? round4(1 / (firstRelevantIdx + 1)) : 0;

    const dcg = computeDcg(gains);
    const corpusIdealGains = chunks
      .map((c) => matchingTerms(c.text).length / expected.length)
      .sort((a, b) => b - a)
      .slice(0, safeTopK);
    const idcg = computeDcg(corpusIdealGains);
    const ndcgAtK = idcg > 0 ? round4(Math.min(1, dcg / idcg)) : 0;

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

  const scored = outcomes.filter((o) => !o.skipped);
  const skippedCases = outcomes.length - scored.length;
  const n = scored.length;
  if (n === 0) {
    return {
      totalCases: outcomes.length,
      scoredCases: 0,
      skippedCases,
      hits: 0,
      hitRatePercent: 0,
      avgRecallPercent: 0,
      mrr: 0,
      avgNdcgAtK: 0,
      avgContextPrecision: 0,
      outcomes,
    };
  }
  const hits = scored.filter((o) => o.hit).length;
  return {
    totalCases: outcomes.length,
    scoredCases: n,
    skippedCases,
    hits,
    hitRatePercent: Math.round((hits / n) * 100),
    avgRecallPercent: Math.round(scored.reduce((s, o) => s + o.recallScore, 0) / n),
    mrr: round4(scored.reduce((s, o) => s + o.reciprocalRank, 0) / n),
    avgNdcgAtK: round4(scored.reduce((s, o) => s + o.ndcgAtK, 0) / n),
    avgContextPrecision: round4(scored.reduce((s, o) => s + o.contextPrecision, 0) / n),
    outcomes,
  };
}

export interface EvidenceCheckChunk {
  score: number;
  text?: string;
}

export interface EvidenceSufficiencyResult {
  sufficient: boolean;
  reason?: string;
}

const COMPARISON_SIGNAL_RE =
  /\b(?:compare|comparison|versus|vs\.?|difference|differences|between|contrast|pros\s+and\s+cons|trade-?offs?|contradict(?:s|ory|ion)?|conflict(?:s|ing)?)\b/i;

const MULTI_SYNTHESIS_SIGNAL_RE =
  /\b(?:all|every|across|summarize|summary|overview|synthesize|breakdown|list|multiple|both|combine|each)\b/i;

const CONJUNCTION_CLAUSE_RE = /\b(?:and|or|as\s+well\s+as|plus|while|whereas)\b/i;

/**
 * Computes an adaptive topK in [3, 8] based on query complexity,
 * comparison/multi-hop signals, and corpus size.
 */
export function computeAdaptiveTopK(query: string, corpusSize: number): number {
  const trimmed = query.trim();
  if (!trimmed) return 3;

  let k = 3;
  const wordCount = trimmed.split(/\s+/).filter(Boolean).length;
  const questionMarks = (trimmed.match(/\?/g) ?? []).length;

  if (COMPARISON_SIGNAL_RE.test(trimmed)) k += 2;
  if (MULTI_SYNTHESIS_SIGNAL_RE.test(trimmed)) k += 1;
  if (CONJUNCTION_CLAUSE_RE.test(trimmed) || questionMarks > 1) k += 1;
  if (wordCount >= 10) k += 1;
  if (wordCount >= 18) k += 1;

  if (Number.isFinite(corpusSize)) {
    if (corpusSize >= 20) k += 1;
    if (corpusSize >= 50) k += 1;
  }

  return Math.max(3, Math.min(8, k));
}

/**
 * Deterministic abstention guard: checks whether retrieved chunks provide
 * sufficient grounded evidence above `minScore` (default 25).
 */
export function detectInsufficientEvidence(
  chunks: ReadonlyArray<EvidenceCheckChunk>,
  minScore = 25
): EvidenceSufficiencyResult {
  if (!chunks || chunks.length === 0) {
    return {
      sufficient: false,
      reason: 'No matching evidence chunks were retrieved for this query.',
    };
  }

  const readableChunks = chunks.filter((c) => c.text === undefined || c.text.trim().length > 0);
  if (readableChunks.length === 0) {
    return {
      sufficient: false,
      reason: 'Retrieved chunks contain no readable text content.',
    };
  }

  const threshold = Number.isFinite(minScore) ? minScore : 25;
  const topScore = readableChunks.reduce(
    (max, c) => (Number.isFinite(c.score) && c.score > max ? c.score : max),
    -Infinity
  );

  if (!Number.isFinite(topScore) || topScore < threshold) {
    const formattedScore = Number.isFinite(topScore) ? topScore : 0;
    return {
      sufficient: false,
      reason: `Highest evidence score (${formattedScore}) is below the minimum threshold (${threshold}).`,
    };
  }

  return { sufficient: true };
}
