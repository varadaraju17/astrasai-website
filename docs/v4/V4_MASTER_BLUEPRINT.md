# Astras AI V4.0 — Phase 0 Master Blueprint & Execution Plan

- **Repository:** `varadaraju17/astrasai-website`
- **Verified V3.0 Beta Baseline:** `staging` === `origin/staging` @ **`2debe41`** (`CI #47`, `#48`, `#49`: all **success**)
- **Production Branch (`main`):** `fd839f1` (**protected — untouched**)
- **Rollback Checkpoint (Recommended on Approval):** tag `v3.0-beta-2debe41` at `2debe41`; develop V4.0 on branch `v4/dev` (or incrementally on `staging` after checkpoint)
- **Additional Spend:** **₹0** (`ALLOW_PAID_INFERENCE=false`; **4/4** providers visually confirmed Free / `$0.00`)
- **Uncommitted Local Files Preserved:** `docs/concepts-160.json`, `docs/COMPLETE_PROJECT_REFERENCE.md` (updated `41/55/11/3/47/3`), plus 5 pre-existing untracked `docs/*` drafts.

---

## 1. Current Verified V3.0 Baseline

- **Scale:** `42` Next.js App Router pages (`104` built routes), `51` Next.js API routes, `23` FastAPI Python files, `94` `src/lib/` modules, `18` Firestore collections (`7/7` composite indexes `READY` on both `astras-ai-staging` and `astras-ai-main`).
- **Tests:** `vitest` (`32 passed | 2 skipped`: `175 passed | 6 skipped`), `pytest` (`39/39`), CI Redis (`2/2`) & Firestore Emulator (`4/4`), Playwright (`smoke.spec.ts`, `workspace.spec.ts` `23/23`).
- **Live Free-Tier Benchmark (`5/5` HTTP `200`, `$0.00`):** `gemini-3.5-flash-lite` (`662 ms`, `158` tok), `gemini-3.1-flash-lite` (`912 ms`, `152` tok), `gpt-oss-20b` (`580 ms`, `338` tok), `gpt-oss-120b` (`635 ms`, `315` tok), `openrouter/free` (`3,142 ms`, truncated at `180` tok — now flagged cleanly).
- **Security:** `ALLOW_PAID_INFERENCE=false`, free-model allowlist, kill switches, atomic Redis Lua quotas/locks, canonical payload-hash idempotency (`409`), validate-before-consume HITL checkpoints, per-tool `requiresApproval` metadata + `ACTION_INTENT_RE`, transactional 4-role RBAC + SHA-256 audit ledger, enterprise RAG bridge, streamed ZIP byte check (`SEC-10`), `piiGuard` (`SEC-12`), `POST`-only MCP (`SEC-13`), CSV formula guard (`SEC-18`), `revokeRefreshTokens` (`SEC-17`).

---

## 2. Remaining V3.0 Acceptance Blockers (Before Calling V3.0 Closed)

1. **Commit/push pending doc updates:** `docs/concepts-160.json` (`41/55/11/3/47/3`) & `docs/COMPLETE_PROJECT_REFERENCE.md`.
2. **Run authenticated staging smoke:** `node scripts/staging-smoke.mjs` signed into `astras-ai-staging` (verifies `/admin` `overview/users/logs` status codes, `/workspace/team`, `/workspace/observability`, `/workspace/agents#mcp`, and `/workspace/workflows` live).
3. **Accepted V3.0 risks carried forward (tracked for V4.0):** `SEC-06` regex HTML sanitizers (mitigated by `sandbox="allow-scripts"`), `pillow==13.0.0` `CVE-2026-137940` upstream-unpatched exception, Cloud Run `--allow-unauthenticated` + `X-Internal-Secret` (`F-25`), `0` scheduled Firestore backups (`DELETE_PROTECTION_ENABLED` ON).
4. **`main` release:** remains strictly gated on explicit owner approval + post-merge re-verification of GitHub Security (`103` Dependabot + `1` Code Scanning alert on old `main`).

---

## 3. Existing Capabilities to Reuse (Do NOT Rebuild)

| V4.0 Module | Reusable V3.0 Foundation |
| --- | --- |
| **M1 Astras AI Brain** | `src/lib/agent/router.ts`, `src/lib/agent/registry.ts`, `src/lib/agent/orchestrator/engine.ts`, `src/components/features/chat/AskAI.tsx` |
| **M2 Agent Studio** | `src/components/features/agents/AgentStudioView.tsx`, `orchestrator/templates.ts` (`10`), `tools/registry.ts`, `approvals/[runId]/decision` |
| **M3 Multi-Agent Collab** | `src/lib/agent/orchestrator/engine.ts`, `compaction.ts` (fair-share head+tail), `deadline.ts` |
| **M4 Knowledge Intelligence** | `firestoreVectorStore.ts`, `ragEngine.ts`, `rrf.ts`, `parentChild.ts`, `queryRewriter.ts`, `tableStats.ts`, `docVersioning.ts`, `citationVerifier.ts`, `file_parser.py` |
| **M5 Persistent Memory** | `persistentState.ts`, `piiGuard.ts`, `rag_workspaces` RBAC pattern *(new Firestore collection required)* |
| **M6 Workflow Automation** | `src/lib/workflows/{engine,types,validator,templates}.ts`, `WorkflowStudioView.tsx` (`measuredById` fixed), QStash helper |
| **M7 MCP & Integrations** | `src/lib/agent/mcp/{server,client}.ts`, `/api/mcp` (`POST`-only JSON-RPC 2.0), `urlSafety.ts` |
| **M8 Adaptive Gateway** | `src/lib/ai/gateway/{execute,modelRegistry,router}.ts`, `tieredModels.ts`, `providerBudget.ts` |
| **M9 Token Optimization** | `compaction.ts`, `chatHistory.ts`, `cache/redisCache.ts`, `geminiText.ts` |
| **M10 Quality Engine** | `evalRunner.ts` (`21`-case suite), `citationVerifier.ts`, `redTeam.ts`, `/api/evals/run`, `EvaluationStudioView.tsx` |
| **M11–M12 Unified UI & Chat** | `WorkspaceShell.tsx`, `workspaceNavData.ts`, `DashboardClient.tsx`, `MarkdownRenderer.tsx`, Aurora Porcelain CSS tokens |
| **M13 Projects & Collab** | `src/lib/workspace/{store,rbac,auditLog,types}.ts`, `TeamManagementView.tsx`, `/api/workspaces/**` |
| **M14–M15 Obs & Security** | `observability/{logger,metrics}.ts`, `/api/observability/snapshot`, `security/{http,rateLimit,redTeam,schemas}.ts`, `firestore.rules` |
| **M16 Local AI Lab** | `src/lib/modelLab/calculators.ts`, `ModelLabView.tsx`, `docker-compose.local.yml` |

---

## 4. Target V4.0 Architecture & Module Boundaries

- **Single Entry Point (`Astras AI Brain`):** User describes an objective → deterministic intent + complexity classifier (`0` tokens / `low` tier) → checks Project/Memory/Knowledge context → routes to either a structured Studio, a single Agent, a bounded Multi-Agent plan, or a saved Workflow → enforces tool-level permissions + immutable HITL checkpoints → aggregates verified, citation-checked output.
- **Unified Resource Ownership (`Org → Workspace → Project`):** Additive `projectId` linking Conversations, Saved Agents, Knowledge Collections, Documents, Workflows, and Run History while preserving existing personal single-user flows (`projectId` / `enterpriseWorkspaceId` optional for backward compatibility).
- **Strict Separation of Production vs Lab:** Production (`Vercel` + `Cloud Run` + `Free APIs`) never depends on `LAB`/`SIM` profiles (`Ollama`, `pgvector`, `Prometheus`, `Grafana`, `vLLM` sims).

---

## 5. Complete 160-Concept Gap Analysis (`docs/concepts-160.json`)

- **Current Baseline:** **`41 VERIFIED` (25.62%) · `55 UNVERIFIED` (34.38%) · `11 LAB` (6.88%) · `3 SIM` (1.88%) · `47 PLANNED` (29.38%) · `3 BLOCKED` (1.88%)**
- **Tier A — Verify Existing (`UNVERIFIED` → `VERIFIED`, highest ROI):**
  - Multi-user staging tests: `#68` (MCP), `#75`/`#132`/`#133` (HITL), `#134` (RAG ACL), `#3`/`#6`/`#7`/`#12`/`#113`/`#117`/`#138` (auth, tx, Redis, idempotency, audit).
  - Live AI/gateway checks: `#24`, `#26`, `#29`, `#31`, `#36`, `#105`, `#108`, `#109`, `#110`, `#160`.
- **Tier B — High-Value ₹0 `PLANNED` Features to Build in V4.0:**
  - RAG: `#50 Reranking`, `#53 Contextual Retrieval`, `#52 HyDE` *(optional experiment)*, `#58 Agentic RAG`.
  - Agents & Memory: `#30 Function Calling`, `#63 ReAct` (bounded), `#65 Reflection` (bounded), `#66 Short-Term Memory`, `#67 Long-Term Memory`, `#72 Agent Handoffs`, `#69 MCP Clients` *(wire existing `mcp/client.ts`!)*.
  - Evals & Optimization: `#82 Error Analysis`, `#87 Answer Relevance`, `#90 Tool-Call Accuracy`, `#98 Prompt Versioning`, `#99 Cost & Latency Evals`, `#103 Semantic Caching` *(permission-aware)*, `#107 TTFT`, `#137 Content Moderation`.
  - Ops & Security: `#20 Load Balancing` *(health/quota-weighted routing)*, `#157 Latency SLOs`, `#116 Queue-Based Agents` *(optional QStash)*.
- **Tier C — Keep Honestly `LAB` / `SIM` / `PLANNED` / `BLOCKED` Under ₹0:**
  - `LAB (11)`: `#4`, `#21`, `#25`, `#33`, `#39`, `#45`, `#141`, `#145`–`#148`.
  - `SIM (3)`: `#142 vLLM`, `#143 Continuous Batching`, `#144 PagedAttention`.
  - `BLOCKED (3)`: `#38 LoRA`, `#40 Distillation`, `#80 Computer Use`.
  - Low-ROI / paid-infra `PLANNED`: `#158 Multi-Region`, `#154 Canary Releases`, `#155 Shadow Traffic`, `#152 Speculative Decoding`, `#46 HNSW` (managed by Firestore vector index), `#57 GraphRAG` (lightweight local experiment only if justified).

---

## 6. Database & API Evolution Strategy (Backward-Compatible, Additive)

New Firestore collections (server-only via `firestore.rules` deny-by-default):
1. `projects` (`workspaceId`, `name`, `description`, `createdBy`, `visibility`, `createdAt`, `updatedAt`)
2. `conversations` & `conversation_messages` (`userId`, `workspaceId?`, `projectId?`, `agentId?`, `title`, `updatedAt`)
3. `agent_configs` (`workspaceId?`, `ownerUid`, `version`, `name`, `instructions`, `allowedTools`, `tier`, `inputSchema`, `outputMode`, `tokenBudget`)
4. `agent_memories` (`scope: user|agent|project|workspace`, `ownerUid`, `workspaceId?`, `projectId?`, `fact`, `sourceRef`, `consentAt`, `expiresAt?`)
5. `workflow_defs` & `workflow_runs` (`workspaceId?`, `projectId?`, `version`, `status`, `trace`, `costStatus`)
6. `eval_datasets`, `eval_runs`, `prompt_versions`

New/extended REST API prefixes (all sharing `requireActiveUser`, `isAllowedOrigin`, `readJsonWithLimit`, `checkRateLimit`):
- `/api/brain/route` (intent decomposition & execution plan)
- `/api/projects/**`, `/api/conversations/**`, `/api/agents/**`, `/api/memories/**`, `/api/workflows/defs/**`, `/api/evals/datasets/**`

---

## 7. Unified UI/UX Roadmap (Aurora Porcelain, Zero Clutter)

Target 12-item sidebar (mapped smoothly from current `workspaceNavData.ts` without breaking existing URLs):
`AI Workspace` (`/workspace/chat`) · `Projects` (`/workspace/projects`) · `Agents` (`/workspace/agents`) · `Agent Teams` (`/workspace/agents?view=teams`) · `Workflows` (`/workspace/workflows`) · `Knowledge` (`/tools/rag-sandbox`) · `Documents` (`/tools/doc-studio`) · `Integrations` (`/workspace/agents#mcp`) · `Evaluations` (`/workspace/evals`) · `Observability` (`/workspace/observability`) · `Team` (`/workspace/team`) · `Settings` (`/dashboard?tab=profile`).

Retain specialized `/tools/*` studios directly accessible from the Brain and Tools directory. Remove duplicate badges and generic follow-up prompts.

---

## 8. Security, Performance & Zero-Cost Strategy

- **₹0 invariants preserved:** `ALLOW_PAID_INFERENCE=false`, free-model allowlist, atomic Redis Lua reservations, kill switches, fail-closed billing/privacy checks, zero auto-paid fallback.
- **Security upgrades targeted in V4.0:** AST HTML sanitizers (`DOMPurify`/`parse5` in TS, `nh3` in Python — closes `SEC-06`), tool-boundary authorization for all consequential actions, memory consent & cross-tenant isolation tests, weekly non-PII backup export script, blocking `npm audit` + `pip-audit` gates.
- **Performance honesty:** Local benchmarks (`p50`/`p95`/`p99`, `TTFT`, cache hits) always labeled separately from live serverless production metrics.

---

## 9. Phased Implementation Plan & Acceptance Criteria

| Phase | Scope | Est. Effort | Exit Criteria |
| --- | --- | :---: | --- |
| **Phase 0** *(this doc)* | Baseline check, rollback plan, blueprint | Done | `2debe41` CI `#49` green; user approves Phase 1 + branching |
| **Phase 1 — Unified Foundation** | Commit pending V3.0 docs, optional `v4/dev` branch + `v3.0-beta-2debe41` tag, `projects`, `conversations`, `agent_memories` schemas + RBAC + APIs + unified workspace shell | ~1–2 days | Unit + cross-tenant tests green; `firestore.rules` updated; existing routes unbroken |
| **Phase 2 — Knowledge Intelligence** | Cloud hybrid search (vector + BM25 RRF), lightweight reranking, synonym/query rewrite, `docVersioning` wiring, `rag_*` emulator tests | ~1–2 days | Expanded golden eval beats V3.0 `80%` Hit@5 (closes `ev-05`, `ev-14`, `ev-19`); `ev-21` unanswerable stays clean refusal |
| **Phase 3 — Agentic Intelligence** | Astras AI Brain router, saved/versioned `agent_configs`, bounded native tool-calling loop (`ReAct` + `Reflection`), Agent Teams handoffs, wire `mcp/client.ts` | ~2–3 days | Tool-call accuracy evals pass; approval/replay/permission tests pass; zero regex-only security gates |
| **Phase 4 — Enterprise Automation** | Persistent `workflow_defs` + `workflow_runs`, business templates, parallel branches, cancellation/resume, safe QStash trigger (where configured) | ~1–2 days | Recovery & duplicate-side-effect tests pass; unsupported nodes clearly disabled |
| **Phase 5 — Intelligence Optimization** | SSE streaming + JSON-mode in AI Gateway, permission-aware semantic cache, health/quota-weighted routing, `TTFT` + error/latency evals, prompt versioning | ~1–2 days | Measured token/latency report compares lightweight vs balanced models honestly |
| **Phase 6 — Premium UX** | Unified conversational workspace (`/workspace/chat`), 12-item nav, dark-mode AA polish, `axe-core` Playwright CI check, remove remaining clutter | ~1–2 days | Desktop/tablet/mobile Playwright + `axe-core` clean; Copy/Export/Stop/Retry verified |
| **Phase 7 — Hardening & Release** | AST HTML sanitizers (`SEC-06`), TS↔Python shared rules, local backup/restore script, remaining feasible `LAB`/`SIM` docs, final `V4_RELEASE_GATE.md`, `concepts-160.json` re-audit | ~1–2 days | All CI/emulator/Redis/E2E gates green; honest `GO` / `NO-GO` for V4.0 |

*(Note: Estimates reflect focused engineering sessions under strictly ₹0 free-tier infrastructure.)*

---

## 10. Immediate Decisions Needed Before Phase 1

1. **Branching:** Keep working incrementally on **`staging`** (after tagging `v3.0-beta-2debe41`), OR create a separate **`v4/dev`** branch from `2debe41`?
2. **V3.0 smoke test:** Commit pending `docs/concepts-160.json` + `docs/COMPLETE_PROJECT_REFERENCE.md` now and run `node scripts/staging-smoke.mjs` first, OR start Phase 1 coding right away?
3. **Phase 1 slice:** Approve starting with **Phase 1 (`projects` + `conversations` + `agent_memories` schemas, rules, APIs, and cross-tenant tests)**?
