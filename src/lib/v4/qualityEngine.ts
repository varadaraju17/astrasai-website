export interface FewShotExample {
  input: string;
  output: string;
}

export interface RubricInput {
  query: string;
  answer: string;
  expectedTerms?: readonly string[];
  citationsValid?: boolean;
}

export interface RubricScoreResult {
  relevanceScore: number;
  completenessScore: number;
  groundingScore: number;
  totalScore: number;
}

export type FailureCategory =
  | 'missing_citation'
  | 'insufficient_evidence'
  | 'schema_invalid'
  | 'hallucinated_claim'
  | 'budget_exhausted'
  | 'other';

export interface TrajectoryEvalResult {
  toolCallPrecision: number;
  toolCallRecall: number;
  orderMatched: boolean;
  passed: boolean;
}

/**
 * #28 Few-Shot Prompting: formats bounded structured examples without exceeding char budget.
 */
export function buildFewShotPrompt(
  systemInstructions: string,
  examples: readonly FewShotExample[],
  userQuery: string,
  maxExamples = 3
): string {
  const selected = examples.slice(0, Math.max(0, maxExamples));
  const exampleBlock = selected
    .map((ex, i) => `Example ${i + 1}:\nInput: ${ex.input.trim()}\nOutput: ${ex.output.trim()}`)
    .join('\n\n');

  return [
    systemInstructions.trim(),
    exampleBlock ? `Reference Examples:\n${exampleBlock}` : '',
    `Task Input:\n${userQuery.trim()}`,
  ]
    .filter(Boolean)
    .join('\n\n');
}

/**
 * #85 Rubric Scoring & #87 Answer Relevance: deterministic 0..100 scoring.
 */
export function scoreAnswerWithRubric(input: RubricInput): RubricScoreResult {
  const qTerms = input.query
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3);
  const ansLower = input.answer.toLowerCase();

  const qHits = qTerms.filter((t) => ansLower.includes(t)).length;
  const relevanceScore = qTerms.length > 0 ? Math.round((qHits / qTerms.length) * 100) : 100;

  const expected = input.expectedTerms ?? [];
  const expHits = expected.filter((t) => ansLower.includes(t.toLowerCase())).length;
  const completenessScore =
    expected.length > 0
      ? Math.round((expHits / expected.length) * 100)
      : input.answer.trim()
        ? 80
        : 0;

  const groundingScore = input.citationsValid === false ? 20 : 100;
  const totalScore = Math.round(
    relevanceScore * 0.35 + completenessScore * 0.4 + groundingScore * 0.25
  );

  return { relevanceScore, completenessScore, groundingScore, totalScore };
}

/**
 * #84 Pairwise Comparison: deterministic winner based on rubric + grounding.
 */
export function compareOutputsPairwise(
  query: string,
  candidateA: { answer: string; citationsValid?: boolean; expectedTerms?: readonly string[] },
  candidateB: { answer: string; citationsValid?: boolean; expectedTerms?: readonly string[] }
): { winner: 'A' | 'B' | 'tie'; scoreA: number; scoreB: number; margin: number } {
  const a = scoreAnswerWithRubric({ query, ...candidateA }).totalScore;
  const b = scoreAnswerWithRubric({ query, ...candidateB }).totalScore;
  const margin = Math.abs(a - b);
  const winner = margin <= 3 ? 'tie' : a > b ? 'A' : 'B';
  return { winner, scoreA: a, scoreB: b, margin };
}

/**
 * #82 Error Analysis: aggregates failed outputs by deterministic root-cause category.
 */
export function categorizeOutputFailures(
  failures: ReadonlyArray<{ id: string; category: FailureCategory }>
): Record<FailureCategory, number> {
  const counts: Record<FailureCategory, number> = {
    missing_citation: 0,
    insufficient_evidence: 0,
    schema_invalid: 0,
    hallucinated_claim: 0,
    budget_exhausted: 0,
    other: 0,
  };
  for (const f of failures) {
    counts[f.category] = (counts[f.category] ?? 0) + 1;
  }
  return counts;
}

/**
 * #90 Tool-Call Accuracy & #91 Trajectory Evals.
 */
export function evaluateAgentTrajectory(params: {
  expectedTools: readonly string[];
  actualTools: readonly string[];
  requireOrder?: boolean;
}): TrajectoryEvalResult {
  const remainingByTool = new Map<string, number>();
  for (const tool of params.expectedTools) {
    remainingByTool.set(tool, (remainingByTool.get(tool) ?? 0) + 1);
  }

  let truePositives = 0;
  for (const tool of params.actualTools) {
    const remaining = remainingByTool.get(tool) ?? 0;
    if (remaining === 0) continue;
    truePositives += 1;
    remainingByTool.set(tool, remaining - 1);
  }

  const toolCallPrecision = params.actualTools.length
    ? Number((truePositives / params.actualTools.length).toFixed(4))
    : 1;
  const toolCallRecall = params.expectedTools.length
    ? Number((truePositives / params.expectedTools.length).toFixed(4))
    : 1;
  const orderMatched =
    !params.requireOrder ||
    (params.expectedTools.length === params.actualTools.length &&
      params.expectedTools.every((tool, index) => tool === params.actualTools[index]));

  return {
    toolCallPrecision,
    toolCallRecall,
    orderMatched,
    passed:
      truePositives === params.expectedTools.length &&
      truePositives === params.actualTools.length &&
      orderMatched,
  };
}
