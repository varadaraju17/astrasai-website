# Astras AI — AI Evaluation Guide

## Principle

LLM-as-a-judge scores are **never** treated as objective ground truth. Every CI gate runs **deterministic, zero-token** evaluations first.

## Live Evaluation Suite (`src/lib/agent/rag/evalRunner.ts`)

- **Hit Rate@k:** Percentage of golden cases where ≥50% of expected terms appear in top-`k` chunks.
- **Expected-Term Recall:** Share of required terms recovered inside retrieved chunks.
- **MRR (Mean Reciprocal Rank):** `1 / rank` of first relevant chunk (≥0.5 term match).
- **nDCG@k:** Normalized Discounted Cumulative Gain against ideal chunk ranking.
- **Context Precision:** Fraction of returned top-`k` chunks meeting relevance threshold.

## Running Locally & in CI

- Unit/regression suites: `npm test` (runs `tests/phase2-platform.test.ts` + `tests/phase5-governance.test.ts` at **0 LLM tokens**).
- Interactive UI: `/workspace/evals` (paste any corpus + JSON golden cases).
- Security regression: `runRedTeamSuite()` in `src/lib/security/redTeam.ts` & `/workspace/security`.
