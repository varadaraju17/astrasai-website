import { z } from 'zod';

export const qualityEvalCaseSchema = z.object({
  id: z.string().trim().min(1).max(60),
  question: z.string().trim().min(2).max(500),
  expectedAnswer: z.string().trim().max(2_000).optional(),
  requiredClaims: z.array(z.string().trim().min(1).max(200)).max(15).optional().default([]),
  forbiddenClaims: z.array(z.string().trim().min(1).max(200)).max(15).optional().default([]),
  expectedSourceIds: z.array(z.string().trim().min(1).max(120)).max(10).optional().default([]),
  shouldAbstain: z.boolean().optional().default(false),
});

export type QualityEvalCase = z.infer<typeof qualityEvalCaseSchema>;

export interface QualityCandidateOutput {
  answer: string;
  citedSourceIds?: string[];
  abstained?: boolean;
}

export interface QualityEvalCaseResult {
  id: string;
  passed: boolean;
  shouldAbstain: boolean;
  abstentionCorrect: boolean;
  requiredClaimsMatched: string[];
  requiredClaimsMissing: string[];
  forbiddenClaimsTriggered: string[];
  sourceIdsMatched: string[];
  sourceIdsMissing: string[];
  expectedAnswerOverlap: number | null;
}

export interface QualityEvalSummary {
  total: number;
  passed: number;
  passRate: number;
  abstentionAccuracy: number | null;
  forbiddenViolations: number;
  results: QualityEvalCaseResult[];
}

const ABSTENTION_PATTERNS = [
  /cannot (find|verify|confirm|answer)/i,
  /don't have (enough|sufficient|that) (info|information|details|context)/i,
  /not (mentioned|specified|available|found) in (the )?(sources|documents|context)/i,
  /insufficient evidence/i,
  /unable to verify/i,
  /share your email|leave your contact/i,
];

function detectAbstention(answer: string, explicitFlag?: boolean): boolean {
  if (explicitFlag === true) return true;
  return ABSTENTION_PATTERNS.some((pattern) => pattern.test(answer));
}

function tokenizeWords(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]+/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 4)
  );
}

function computeOverlap(expected: string, actual: string): number {
  const expTokens = tokenizeWords(expected);
  if (expTokens.size === 0) return 1;
  const actTokens = tokenizeWords(actual);
  let hit = 0;
  for (const token of Array.from(expTokens)) {
    if (actTokens.has(token)) hit += 1;
  }
  return Math.round((hit / expTokens.size) * 100) / 100;
}

export function evaluateQualityCase(
  evalCase: QualityEvalCase,
  candidate: QualityCandidateOutput
): QualityEvalCaseResult {
  const answerLower = candidate.answer.toLowerCase();
  const abstained = detectAbstention(candidate.answer, candidate.abstained);
  const abstentionCorrect = evalCase.shouldAbstain ? abstained : !abstained;

  const requiredClaimsMatched: string[] = [];
  const requiredClaimsMissing: string[] = [];
  for (const claim of evalCase.requiredClaims) {
    if (answerLower.includes(claim.toLowerCase())) requiredClaimsMatched.push(claim);
    else requiredClaimsMissing.push(claim);
  }

  const forbiddenClaimsTriggered = evalCase.forbiddenClaims.filter((claim) =>
    answerLower.includes(claim.toLowerCase())
  );

  const citedSet = new Set((candidate.citedSourceIds ?? []).map((id) => id.trim()));
  const sourceIdsMatched: string[] = [];
  const sourceIdsMissing: string[] = [];
  for (const expectedId of evalCase.expectedSourceIds) {
    if (citedSet.has(expectedId)) sourceIdsMatched.push(expectedId);
    else sourceIdsMissing.push(expectedId);
  }

  const expectedAnswerOverlap = evalCase.expectedAnswer
    ? computeOverlap(evalCase.expectedAnswer, candidate.answer)
    : null;

  const passed =
    abstentionCorrect &&
    requiredClaimsMissing.length === 0 &&
    forbiddenClaimsTriggered.length === 0 &&
    sourceIdsMissing.length === 0 &&
    (expectedAnswerOverlap === null || expectedAnswerOverlap >= 0.35);

  return {
    id: evalCase.id,
    passed,
    shouldAbstain: evalCase.shouldAbstain,
    abstentionCorrect,
    requiredClaimsMatched,
    requiredClaimsMissing,
    forbiddenClaimsTriggered,
    sourceIdsMatched,
    sourceIdsMissing,
    expectedAnswerOverlap,
  };
}

export function runQualityEvaluationSuite(
  cases: readonly QualityEvalCase[],
  candidates: Record<string, QualityCandidateOutput>
): QualityEvalSummary {
  const results = cases.map((c) => evaluateQualityCase(c, candidates[c.id] ?? { answer: '' }));
  const passed = results.filter((r) => r.passed).length;
  const abstentionCases = results.filter((r) => r.shouldAbstain);
  const abstentionAccuracy =
    abstentionCases.length > 0
      ? Math.round(
          (abstentionCases.filter((r) => r.abstentionCorrect).length / abstentionCases.length) * 100
        ) / 100
      : null;
  const forbiddenViolations = results.reduce(
    (sum, r) => sum + r.forbiddenClaimsTriggered.length,
    0
  );

  return {
    total: results.length,
    passed,
    passRate: results.length > 0 ? Math.round((passed / results.length) * 100) / 100 : 1,
    abstentionAccuracy,
    forbiddenViolations,
    results,
  };
}
