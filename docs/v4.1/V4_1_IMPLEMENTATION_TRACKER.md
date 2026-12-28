# Astras AI V4.1 — Prioritized Implementation Tracker

**Baseline Commit:** `6a2cc73` (`staging`) | **Rollback Tag:** `v3.0-beta-2debe41` | **Budget:** ₹0 (`ALLOW_PAID_INFERENCE=false`)

## Sprint Status

| Sprint | Title | Status | Target Scope | Gate Criteria |
|---|---|---|---|---|
| **Sprint 0** | Baseline & Release Gate | **DONE** | Lock `6a2cc73`, verify baseline tests, document local blockers, create V4.1 blueprint & tracker | `tsc`/`lint`/`vitest`/`pytest`/`ruff`/`check-concepts` verified |
| **Sprint 1** | Verify 55 `UNVERIFIED` Concepts | **DONE** | Audit all 55 `UNVERIFIED` concepts (Backend, LLM, RAG, Agents, Evals, System Design, Security, Deployment) with source + test evidence; add targeted tests for gaps | **31 promoted -> `83` VERIFIED**; **24** cloud/runtime-gated kept `UNVERIFIED` (`tests/v4.1-sprint1-verify.test.ts` 7/7) |
| **Sprint 2** | Brain 2.0, Agents 2.0 & Memory 2.0 | **DONE** | `decomposeMultiIntentGoal` (10-case holdout), agent `draft`/`published` + `duplicateAgentConfig` + `searchAgentConfigs`, memory scopes/expiry/correction | `tests/v4.1-sprint2-brain-agents.test.ts` (15/15) |
| **Sprint 3** | RAG 2.0 & Document Intelligence | **DONE** | `computeAdaptiveTopK`, `detectInsufficientEvidence`, `docIntelligence.ts` validation & deterministic extraction, 8-case holdout RAG eval | `tests/v4.1-sprint3-rag-docs.test.ts` (5/5) |
| **Sprint 4** | Workflows 2.0 & MCP Hub | **DONE** | `executeParallelWorkflowWaves` (`Promise.all` + backoff + `AbortSignal`), `mcpMarketplace.ts` verified connectors & `untrustedExternalData` sanitizer | `tests/v4.1-sprint4-workflows-mcp.test.ts` (6/6) |
| **Sprint 5** | Gateway 2.0 & Token Optimization | **DONE** | `TASK_ROUTING_PROFILES`, `selectRoutingProfile`, `measureTokenSavings`, `promptVersion` cache invalidation in `semanticCache.ts` | `tests/v4.1-sprint5-gateway-opt.test.ts` (5/5) |
| **Sprint 6** | Unified Chat 2.0 & Projects UX | **DONE** | Conversation search/rename/archive in `UnifiedChatView.tsx`, `canAccessProjectResource` & `buildProjectExportBundle` | `tests/v4.1-sprint6-ux-projects.test.ts` (3/3) |
| **Sprint 7** | Planned & Lab/Sim Concepts | **DONE** | Implemented `src/lib/v4/qualityEngine.ts` (`#28`, `#82`, `#84`, `#85`, `#87`, `#90`, `#91`); promoted 7 -> **`90` VERIFIED** | `tests/v4.1-sprint7-8-release.test.ts` + `check-concepts.mjs` PASS |
| **Sprint 8** | Security, Perf & Final V4.1 Gate | **DONE** | Bounded concurrency tests (`20` parallel waves + `10` isolated cache writes), full V4.1 docs & `V4_1_FINAL_RELEASE_GATE.md` | `47/49` Vitest (`257` passed, `7` env-skipped), `39` pytest, `0` ruff/tsc/eslint, `114` routes built |

---

## 55 `UNVERIFIED` Concepts Queue (Sprint 1)

- **Backend Engineering (11):** `#3 JWT/OAuth`, `#6 Transactions`, `#7 Redis Caching`, `#9 Message Queues`, `#10 Background Jobs`, `#11 Webhooks`, `#12 Idempotency`, `#15 WebSockets/SSE`, `#16 Docker`, `#18 Logging`, `#19 Metrics`
- **LLM Engineering (8):** `#24 Context Window`, `#26 Temperature/Top-p`, `#29 Structured Outputs`, `#31 Reasoning Models`, `#34 Hallucinations`, `#35 Multimodal Input`, `#36 Streaming` *(7)* + `#105` below
- **RAG Engineering (4):** `#41 Embeddings`, `#44 Vector Databases`, `#47 Metadata Filters`, `#51 Query Rewriting`
- **AI Agents (9):** `#61 Tool Calling`, `#62 Agent Loop`, `#64 Planning`, `#68 MCP Servers`, `#73 Orchestrator-Worker`, `#74 State & Checkpoints`, `#75 Human in the Loop`, `#77 Error Recovery` *(8)*
- **AI Evaluations (4):** `#81 Golden Datasets`, `#86 Faithfulness`, `#96 User Feedback`, `#97 Tracing`
- **AI System Design (9):** `#101 Model Routing`, `#105 Token Budgets`, `#106 Streaming Replies`, `#108 Throughput & Latency`, `#109 LLM Gateway`, `#110 Provider Rate Limits`, `#112 Asynchronous Pipelines`, `#113 Multi-Tenant Design`, `#117 Idempotent Tools`
- **AI Security (9):** `#124 OWASP LLM Top 10`, `#130 Tool Sandboxing`, `#132 Agent Authorization`, `#133 Human Approval`, `#134 RAG Access Control`, `#135 MCP Server Trust`, `#136 Data Poisoning`, `#138 Audit Logs`, `#139 Rate-Limit Abuse`
- **AI Deployment (3):** `#149 Autoscaling`, `#151 Serverless Inference`, `#160 Cost Dashboards`
