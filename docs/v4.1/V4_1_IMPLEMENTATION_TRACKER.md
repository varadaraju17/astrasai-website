# Astras AI V4.1 — Prioritized Implementation Tracker

**Baseline Commit:** `6a2cc73` (`staging`) | **Rollback Tag:** `v3.0-beta-2debe41` | **Budget:** ₹0 (`ALLOW_PAID_INFERENCE=false`)

## Sprint Status

| Sprint | Title | Status | Target Scope | Gate Criteria |
|---|---|---|---|---|
| **Sprint 0** | Baseline & Release Gate | **DONE** | Lock `6a2cc73`, verify baseline tests, document local blockers, create V4.1 blueprint & tracker | `tsc`/`lint`/`vitest`/`pytest`/`ruff`/`check-concepts` verified |
| **Sprint 1** | Verify 55 `UNVERIFIED` Concepts | **DONE** | Audit all 55 `UNVERIFIED` concepts (Backend, LLM, RAG, Agents, Evals, System Design, Security, Deployment) with source + test evidence; add targeted tests for gaps | **31 promoted -> `83` VERIFIED**; **24** cloud/runtime-gated kept `UNVERIFIED` (`tests/v4.1-sprint1-verify.test.ts` 7/7) |
| **Sprint 2** | Brain 2.0, Agents 2.0 & Memory 2.0 | **NEXT** | Multi-intent/compound Brain routing + holdout eval, agent draft/publish/clone/search, memory scopes/expiry/correction/access logs | Holdout intent accuracy + downstream task evals pass |
| **Sprint 3** | RAG 2.0 & Document Intelligence | **PENDING** | Holdout RAG benchmark (synonyms, multi-doc, numerical, contradictory, multilingual, abstention) + Doc Intelligence error/confidence hardening | Dev vs holdout RAG metrics recorded |
| **Sprint 4** | Workflows 2.0 & MCP Hub | **PENDING** | Bounded parallel node execution, conditional branches, exponential backoff, MCP connector registration & execution logs | Parallel execution, idempotency & recovery tests pass |
| **Sprint 5** | Gateway 2.0 & Token Optimization | **PENDING** | Task-specific routing profiles, cache invalidation on doc/perm change, token/latency/cache hit benchmarks | Measured tokens & latency report |
| **Sprint 6** | Unified Chat 2.0 & Projects UX | **PENDING** | Conversation search/rename/delete, attachments, project propagation, Playwright desktop/tablet/mobile UI/UX verification | Clean browser checks, zero clutter |
| **Sprint 7** | Planned & Lab/Sim Concepts | **PENDING** | Feasible zero-cost `PLANNED` concepts (Few-Shot, Error Analysis, Rubric Scoring, Answer Relevance, Tool-Call Accuracy, Trajectory Evals) + reproducible `LAB`/`SIM` scripts | `concepts-160.json` SSOT check passes |
| **Sprint 8** | Security, Perf & Final V4.1 Gate | **PENDING** | Targeted security regression, bounded concurrency/failure recovery, `V4_1_FINAL_RELEASE_GATE.md` | Honest GO/NO-GO report |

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
