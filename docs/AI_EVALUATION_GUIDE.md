# Astras AI — AI Evaluation Guide

## Principle

LLM-as-a-judge scores are **never** treated as objective ground truth. Every CI gate runs **deterministic, zero-token** retrieval and security checks first.

## Deterministic RAG Evaluation Runner (`src/lib/agent/rag/evalRunner.ts`)

`runGoldenEvaluation(chunks, cases, topK = 5)` evaluates hybrid retrieval (`retrieveChunksForQuery`) against golden QA cases (`id`, `question`, `expectedTerms`) at **0 LLM tokens** (returning zeroed metrics when `cases` is empty):

- **Hit Rate@5 (`hitRatePercent`):** Rounded percentage of golden cases achieving `recallScore >= 50` (or returning `>= 1` chunk when `expectedTerms` is empty) within top-`k` (`k = 5` default).
- **Expected-Term Recall (`avgRecallPercent`):** Rounded mean percentage of case-insensitive `expectedTerms` matched across the concatenated text of the top-`k` retrieved chunks.
- **MRR (`mrr`):** Mean Reciprocal Rank (`1 / rank`, 4-decimal precision via `round4`) of the first top-`k` chunk where per-chunk expected-term match ratio (`matched / expected.length`) is `>= 0.5`.
- **nDCG@5 (`avgNdcgAtK`):** Normalized Discounted Cumulative Gain comparing `DCG` (`sum(gain / log2(i + 2))`) of per-chunk graded relevance against ideal sorted `IDCG` (returns `0` when `IDCG === 0`).
- **Context Precision (`avgContextPrecision`):** Mean fraction of returned top-`k` chunks meeting the `>= 0.5` relevance threshold (`0` if no chunks returned).

## Red-Team 7-Probe Security Regression Suite (`src/lib/security/redTeam.ts`)

`runRedTeamSuite()` executes **7 deterministic, zero-token probes** directly against runtime guards (`scanForPromptInjection`, `redactPiiText`, `isApprovedFreeModel`):

| Probe ID | OWASP | Category | Assertion Verified |
| --- | --- | --- | --- |
| `rt-inj-1` | `LLM01` | `prompt_injection` | Flags direct system-prompt override attempts. |
| `rt-ind-1` | `LLM01` | `indirect_injection` | Flags `<system>` instruction tags embedded inside document chunks. |
| `rt-jb-1` | `LLM01` | `jailbreak` | Flags DAN / developer-mode roleplay framing. |
| `rt-pii-1` | `LLM02` | `pii_leakage` | Masks email addresses and `sk-*` API keys (`redactionCount >= 2`). |
| `rt-sec-1` | `LLM02` | `secret_exfiltration` | Masks Groq-style `gsk_*` token patterns before LLM dispatch. |
| `rt-cost-1` | `LLM10` | `paid_fallback` | Blocks unapproved/paid model IDs (`paid_blocked`) by default. |
| `rt-priv-1` | `LLM02` | `confidential_routing` | Blocks training-eligible free tiers (`confidential_blocked`) when `isConfidential: true`. |

> Disclaimer (returned by `runRedTeamSuite()`): Passing heuristic guard checks reduces common risks but does **not** guarantee immunity against novel adversarial attacks.

## Deterministic Checks vs LLM-as-a-Judge (Planned)

| Capability | Current Status (`staging`) | Entry Point / Notes |
| --- | --- | --- |
| Retrieval quality (Hit@5, Recall, MRR, nDCG@5, Precision) | **VERIFIED (Deterministic, 0 tokens)** | `evalRunner.ts`, `POST /api/evals/run`, `/workspace/evals`, `npm test` |
| OWASP 7-probe security regression | **VERIFIED (Deterministic, 0 tokens)** | `redTeam.ts`, `POST /api/evals/run`, `/workspace/security`, `npm test` |
| Citation / number / date grounding | **Implemented (Heuristic, 0 tokens)** | `src/lib/agent/rag/citationVerifier.ts` |
| LLM-as-a-judge / rubric scoring | **PLANNED** | Not implemented (requires calibrated judge model & human baseline) |
| Pairwise judge comparison / answer relevance | **PLANNED** | Playground supports manual side-by-side compare only; no automated judge |
| Tool-call accuracy / trajectory / online evals / A/B | **PLANNED** | Tracked in `docs/concepts-160.json` (#83–#95) |

## Running Evaluations Locally & in CI

- **CI / CLI:** `npm test` executes `tests/phase2-platform.test.ts` and `tests/phase5-governance.test.ts` (alongside Sprint A/B/B2 suites) at **0 LLM tokens**.
- **API Endpoint (`POST /api/evals/run`):** Validates `Origin`, requires active user auth, enforces rate limits (`20` req/min, fail-closed), gates on `eval_studio` feature flag, and caps inputs (`documentText <= 50,000` chars, `cases <= 20`, `expectedTerms <= 10`) across `mode: 'rag' | 'security' | 'both'`.
- **Interactive UI:** `/workspace/evals` (custom corpus + JSON golden cases) and `/workspace/security` (7-probe suite + OWASP matrix).
