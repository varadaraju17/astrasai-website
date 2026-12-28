# Astras AI — 160-Concept Engineering Coverage Matrix

Last updated: **2026-12-28** on `staging` (synced with `docs/concepts-160.json`, commit `47547b3`).

**Status codes:** `VERIFIED` (code + automated/CI evidence) · `UNVERIFIED` (implemented, pending live staging check) · `LAB` (reproducible local experiment) · `SIM` (explicitly labeled simulation) · `PLANNED` (roadmap) · `BLOCKED` (hardware/free-tier limit).

## Summary Counts (`docs/concepts-160.json` SSOT)

| VERIFIED | UNVERIFIED | LAB | SIM | PLANNED | BLOCKED | Total |
| -------: | ---------: | --: | --: | ------: | ------: | ----: |
|       35 |         61 |  11 |   3 |      47 |       3 |   160 |

> Item #60 combines `MRR & nDCG` to preserve the 20-item block numbering (`1–20` … `141–160`).

| Range   | Domain              | Summary (Sprint 1)                                                                                                                                                                                                                                                                                                                                                          |
| ------- | ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1–20    | Backend Engineering | Strong base: REST, Zod/Pydantic, Firebase Auth, Firestore indexes (deploy workflow fixed), Redis cache/rate-limits/idempotency, QStash, SSE, Docker, CI (Prettier fixed). Missing: Postgres, Prometheus metrics, adaptive load balancing.                                                                                                                                   |
| 21–40   | LLM Engineering     | Strong base: context caps, structured JSON, reasoning tier, streaming, citation hallucination checks, multimodal studios. Missing: Playground temp/top-p, native function calling (#30), prompt caching, token pricing, Model Lab (#21–23, #25, #37–40).                                                                                                                    |
| 41–60   | RAG Engineering     | Strong base: `gemini-embedding-001`, cosine/RRF hybrid search, BM25, parent-child, local query rewriter, multi-format parser, citations, Recall@k runner. Missing: pgvector/HNSW, reranking, HyDE, contextual retrieval, GraphRAG, Agentic RAG, MRR/nDCG.                                                                                                                   |
| 61–80   | AI Agents           | Sprint 1 added **Unified Zod Tool Registry** (`src/lib/agent/tools/`). Missing: native tool loop, ReAct, planning, reflection, long-term memory, MCP server/client, compaction, orchestrator-worker, checkpoints, A2A. Computer Use is `BLOCKED` on ₹0 cloud.                                                                                                               |
| 81–100  | AI Evaluations      | Base: golden `rag_eval_cases`, deterministic faithfulness check, regression tests, feedback UI, `X-Request-Id` tracing. Missing: LLM-as-a-judge, pairwise, rubric, context P/R, tool/trajectory evals, CI eval gate, A/B tests, prompt versioning, red-team suite.                                                                                                          |
| 101–120 | AI System Design    | Sprint 1 added **per-model RPD/TPD + strict free-only lock** (`providerBudget.ts`, `env.ts`). Missing: semantic/prefix cache, TTFT, percentiles, unified gateway, multi-tenant orgs, queue-based agents, live FinOps charts.                                                                                                                                                |
| 121–140 | AI Security         | Base: injection scan, quarantine, input/output Zod + HTML sanitizer, PII redaction, sandboxed iframes, HMAC/QStash auth, admin audit logs, fail-closed limits, **widget CORS hardened in Sprint 1**, **confidential-data routing gate added in Sprint 1**. Missing: OWASP doc/suite, least-privilege agent RBAC, MCP trust, hash-chained audit logs, automated red teaming. |
| 141–160 | AI Deployment       | Base: Cloud Run scale-to-zero, serverless stack, fallback providers. Missing: vLLM/quant/GGUF local labs, VRAM/cost calculators, cold-start benchmarks, canary/shadow/drift/SLO automation, multi-region doc/sim, FinOps dashboard.                                                                                                                                         |

## Sprint 1 Concept Status Updates

| #   | Concept                            | New Status                      | Evidence / Files                                                                             |
| --- | ---------------------------------- | ------------------------------- | -------------------------------------------------------------------------------------------- |
| 5   | Indexes                            | UNVERIFIED (deploy bug fixed)   | `.github/workflows/deploy-firestore.yml` now deploys `firestore:rules,firestore:indexes`     |
| 17  | CI/CD                              | VERIFIED locally (push pending) | Prettier formatting resolved; full `tsc`, `lint`, `format:check`, `vitest`, `audit`, `build` |
| 61  | Tool Calling (Registry foundation) | UNVERIFIED (scaffolded)         | `src/lib/agent/tools/{types,zeroCostTools,registry}.ts` + `tests/sprint1-guardrails.test.ts` |
| 105 | Token Budgets                      | VERIFIED (unit-tested)          | `MODEL_FREE_TIER_LIMITS` + `reserveModelCall()` in `src/lib/security/providerBudget.ts`      |
| 110 | Provider Rate Limits               | VERIFIED (unit-tested)          | Reconciled defaults (`groq: 300`, `openrouter: 50`, `gemini: 500`, `cloudflare: 100`)        |
| 128 | Data Leakage (Confidential Gate)   | VERIFIED (unit-tested)          | `isApprovedFreeModel(..., { isConfidential: true })` blocks `trainsOnData` tiers             |
| 139 | Rate-Limit / CORS Abuse            | VERIFIED (unit-tested)          | `src/app/api/tools/rag-widget-chat/route.ts` `OPTIONS` + empty-allowlist guard               |

## Phase 1 Concept Status Updates

| #   | Concept                         | New Status             | Evidence / Files                                                                                               |
| --- | ------------------------------- | ---------------------- | -------------------------------------------------------------------------------------------------------------- |
| 113 | Multi-Tenant Design             | VERIFIED (unit-tested) | `src/lib/workspace/{types,rbac,store}.ts`, `/api/workspaces/**`, `firestore.indexes.json`                      |
| 132 | Workspace / Agent Authorization | VERIFIED (unit-tested) | `src/lib/workspace/rbac.ts` (`hasWorkspacePermission`, `canAssignWorkspaceRole`, `assertWorkspaceTenantMatch`) |
| 138 | Tamper-Evident Audit Logs       | VERIFIED (unit-tested) | `src/lib/workspace/auditLog.ts` (SHA-256 hash chain + `verifyAuditChain`)                                      |

## Phase 2 Concept Status Updates

| #       | Concept                   | New Status                  | Evidence / Files                                                                                |
| ------- | ------------------------- | --------------------------- | ----------------------------------------------------------------------------------------------- |
| 26      | Temperature / Top-p       | VERIFIED (unit-tested + UI) | `/workspace/playground` + `src/lib/ai/gateway/execute.ts`                                       |
| 59–60   | Recall@k, MRR & nDCG      | VERIFIED (unit-tested)      | `src/lib/agent/rag/evalRunner.ts` + `tests/phase2-platform.test.ts`                             |
| 88      | Context Precision         | VERIFIED (unit-tested)      | `src/lib/agent/rag/evalRunner.ts` (`avgContextPrecision`)                                       |
| 101–102 | Model Routing & Fallbacks | VERIFIED (unit-tested)      | `src/lib/ai/gateway/{modelRegistry,router,execute}.ts` (Groq/Gemini/OpenRouter/Cloudflare text) |
| 109     | LLM Gateway               | VERIFIED (unit-tested)      | `/api/gateway/{models,chat}` + `src/lib/ai/gateway/*`                                           |
| 119     | Cost per Request          | VERIFIED (shadow USD)       | `estimateShadowCostUsd()` + `actualCostUsd: 0`                                                  |
| 128     | Confidential Routing Gate | VERIFIED (unit-tested)      | `selectGatewayCandidates({ isConfidential: true })` excludes `trainsOnData` tiers               |

## Phase 3 Concept Status Updates

| #         | Concept                                   | New Status             | Evidence / Files                                                                           |
| --------- | ----------------------------------------- | ---------------------- | ------------------------------------------------------------------------------------------ |
| 62–64, 73 | Agent Loop, Planning, Orchestrator-Worker | VERIFIED (unit-tested) | `src/lib/agent/orchestrator/{engine,templates,types}.ts` + `/api/orchestrator/run`         |
| 68–69     | MCP Servers & Clients                     | VERIFIED (unit-tested) | `/api/mcp`, `src/lib/agent/mcp/{server,client}.ts` (stateless 2026-07-28 + SSRF allowlist) |
| 71        | Context Compaction                        | VERIFIED (unit-tested) | `src/lib/agent/orchestrator/compaction.ts`                                                 |
| 74–76     | Checkpoints, HITL & Stop Conditions       | VERIFIED (unit-tested) | `engine.ts` (`maxSteps`, `tokenBudget`, `awaiting_approval` pause/resume)                  |
| 129, 135  | Least-Privilege Tools & MCP Trust         | VERIFIED (unit-tested) | Per-agent `allowedTools` + `validateRemoteMcpEndpoint()`                                   |

## Phase 4 Concept Status Updates

| #     | Concept                                 | New Status             | Evidence / Files                                                                                        |
| ----- | --------------------------------------- | ---------------------- | ------------------------------------------------------------------------------------------------------- |
| 12–13 | Idempotency & Retries / Backoff         | VERIFIED (unit-tested) | `src/lib/workflows/engine.ts` (`idempotencyKey`, exponential backoff)                                   |
| 74–77 | State/Checkpoints, HITL, Error Recovery | VERIFIED (unit-tested) | `/workspace/workflows`, `validator.ts` (Kahn DAG), `engine.ts` (`error_handler`, approval pause/resume) |

## Phase 5 Concept Status Updates

| #                 | Concept                                           | New Status                  | Evidence / Files                                                                              |
| ----------------- | ------------------------------------------------- | --------------------------- | --------------------------------------------------------------------------------------------- |
| 81, 88–89, 92–93  | Golden Datasets, Context Precision, CI Evals      | VERIFIED (unit-tested)      | `/workspace/evals`, `/api/evals/run`, `tests/phase5-governance.test.ts`                       |
| 107–108, 118, 160 | TTFT, P50/P95/P99, Observability, FinOps          | VERIFIED (unit-tested + UI) | `src/lib/observability/metrics.ts`, `/api/observability/snapshot`, `/workspace/observability` |
| 121–124, 140      | Injection, Jailbreaks, OWASP LLM Top 10, Red Team | VERIFIED (unit-tested)      | `src/lib/security/redTeam.ts`, `/workspace/security`, `docs/SECURITY_THREAT_MODEL.md`         |

## Phase 6 & 7 Concept Status Updates

| #                   | Concept                                                            | New Status                   | Evidence / Files                                                                      |
| ------------------- | ------------------------------------------------------------------ | ---------------------------- | ------------------------------------------------------------------------------------- |
| 21, 25, 39, 145–148 | Tokenization, KV Cache, Quantization, GGUF, VRAM & GPU-vs-API Cost | VERIFIED (calculators) / LAB | `src/lib/modelLab/calculators.ts`, `/workspace/model-lab`, `docker-compose.local.yml` |
| 142–144, 152        | vLLM, Continuous Batching, PagedAttention, Speculative Decoding    | SIM (explicitly labeled)     | `simulateContinuousBatching()` & `/workspace/model-lab`                               |
| 158                 | Multi-Region Deployment                                            | SIM / DOC                    | `docs/DISASTER_RECOVERY.md` (free tier is single-region)                              |
| 80                  | Computer Use                                                       | BLOCKED (₹0 cloud)           | Requires isolated browser VM outside free serverless stack                            |

## Final Documentation Suite (`docs/`)

`ENTERPRISE_BLUEPRINT.md`, `REPOSITORY_AUDIT.md`, `CONCEPT_COVERAGE_160.md`, `ARCHITECTURE.md`, `DATABASE_DESIGN.md`, `API_SPECIFICATION.md`, `SECURITY_THREAT_MODEL.md`, `ZERO_COST_INFRASTRUCTURE.md`, `IMPLEMENTATION_ROADMAP.md`, `TEST_STRATEGY.md`, `AI_EVALUATION_GUIDE.md`, `DEPLOYMENT_RUNBOOK.md`, `DISASTER_RECOVERY.md`, `OPERATIONS_GUIDE.md`, `KNOWN_LIMITATIONS.md` (all 15 deliverables complete alongside existing `OPERATIONS.md` and `V2_*` reports).
