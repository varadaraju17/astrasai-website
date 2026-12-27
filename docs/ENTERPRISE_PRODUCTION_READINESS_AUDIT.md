# Astras AI Enterprise OS — Independent Read-Only Production Readiness Audit

**Audit Type:** Independent Principal AI Platform Architect, Senior Security Engineer & Production Readiness Review  
**Repository:** `varadaraju17/astrasai-website`  
**Branch:** `staging`  
**Audited Code HEAD:** `971562a9fc4e60db785f83ab24c6a6acd04b1f31` (docs pushed in `5ab157a`)  
**Comparison Base:** `e6d1240` (8 commits on `staging`: `2e0ec90` → `5ab157a`)  
**Latest CI Run (`staging`):** `52133861276` — **SUCCESS (`1m37s`)** (6 consecutive green CI runs)  
**Mode:** Strictly Read-Only Audit (subsequently committed verbatim to `docs/` in `5ab157a`; updated with handoff Sections 13–18)  
**Additional Spend Policy:** ₹0 strictly observed

---

## 1. Executive Summary

> **Final Verdict: `NO-GO` for Production / Commercial Pilot Launch on `main`**  
> **Conditional Verdict: `READY FOR INTERNAL ENGINEERING STAGING VALIDATION ONLY`** (after fixing P0/P1 blockers and executing live staging acceptance tests).

CI is genuinely green on `origin/staging` (run `52045777471`, `FastAPI Backend` + `Next.js Web` both passed in `1m46s`), `npm audit` reports **`0` vulnerabilities** on `staging`, and existing marketing/tool studios remain structurally intact with zero build regressions (`103/103` pages built, `136/141` Vitest tests passing).

**However, independent code-level inspection disproves several production-readiness claims made by the implementation summary and `docs/`:**

1. **Strict ₹0 enforcement does NOT cover legacy AI routes:** `ALLOW_PAID_INFERENCE`, `isApprovedFreeModel()`, and `reserveModelCall()` are called **only** in `src/lib/ai/gateway/{execute,router}.ts`. All **14 other outbound LLM paths** (across `src/lib/`, `src/app/api/tools/`, and `backend/app/services/llm_providers.py`) bypass those checks.
2. **Cross-tenant data leak in workflow idempotency cache (P0/P1):** `idempotencyStore` in `src/lib/workflows/engine.ts:15,195` keys strictly by caller-supplied `idempotencyKey` with **no `userId` or `workspaceId` scoping**.
3. **Bypassable Human-in-the-Loop (HITL) approvals & non-persistent checkpoints:** Neither `orchestrator/engine.ts` nor `workflows/engine.ts` persists checkpoints; any caller can send `approvalDecision: "approved"` on the very first request to bypass approval gates, and resuming a workflow re-runs all upstream nodes from node 0.
4. **Hardcoded cost telemetry & weak RBAC on Observability:** `GET /api/observability/snapshot` hardcodes `actualCostUsd: 0` (`route.ts:24`), allows **any signed-in user** (`requireActiveUser`, not `requireAdmin`) to inspect global provider/Redis/QStash status, and `ObservabilityView.tsx:105` displays **`₹{data.actualCostUsd}`** (INR symbol next to a USD field).
5. **Orphaned / disconnected modules:** `docVersioning.ts`, `mcp/client.ts`, `observability/metrics.ts`, and `POST /api/evals/run` have **zero production callers** in `src/`. Enterprise `workspaces` and `rag_workspaces` are completely decoupled. `dark:` mode has **0 occurrences** across `src/`.
6. **Workflow engine gaps vs 16 advertised node types:** `loop` is a no-op stub, `conditional` does not branch (executes all nodes linearly), `http_request` always fails, `notification` is draft-only, and `mcp_tool` passes `{ text }` even for tools requiring `{ url, html }` or `{ csvText }`.
7. **Thin documentation & incomplete 160-concept tracking:** All 15 `docs/*.md` files exist, totaling only **612 lines across all 19 files in `docs/`** (many are 11–25 line outlines), and `CONCEPT_COVERAGE_160.md` (88 lines) does **not** enumerate all 160 concepts individually.

---

## 2. Verified Architecture (Actual Code vs Documented Design)

```mermaid
flowchart TB
  subgraph Client["Browser / Next.js 16 (Aurora Porcelain, Light-Only — 0 dark: classes)"]
    WS["/workspace (static overview + stale Phase 2-6 notice)"]
    PG["/workspace/playground -> POST /api/gateway/chat"]
    AG["/workspace/agents -> POST /api/orchestrator/run + GET /api/mcp"]
    WF["/workspace/workflows -> POST /api/workflows/run (read-only ReactFlow)"]
    EV["/workspace/evals (100% client-side, never calls /api/evals/run)"]
    SEC["/workspace/security (100% client-side heuristic tests)"]
    OBS["/workspace/observability -> GET /api/observability/snapshot (any user!)"]
    LAB["/workspace/model-lab (100% client-side math & simulation)"]
    LEG["Legacy /tools/*, /agent, /demo-preview"]
  end

  subgraph NewAPI["Phase 1-5 API Routes"]
    WAPI["/api/workspaces/** (RBAC + Firestore hash-chain)"]
    GAPI["/api/gateway/{models,chat} (uses reserveModelCall)"]
    MAPI["/api/mcp (stateless JSON-RPC, failClosed: false)"]
    OAPI["/api/orchestrator/run (stateless, no checkpoint store)"]
    WFAPI["/api/workflows/run (in-memory global idempotencyStore!)"]
    EAPI["/api/evals/run (orphaned — 0 UI callers)"]
    OAPI2["/api/observability/snapshot (hardcoded actualCostUsd: 0)"]
  end

  subgraph LegacyAPI["Legacy AI Routes (14 Paths — NO ALLOW_PAID_INFERENCE check)"]
    L1["src/lib/ai/responder.ts (/api/ask)"]
    L2["src/lib/demo/localGenerator.ts & providers.ts"]
    L3["src/lib/agent/llmRouter.ts (/api/agent/run)"]
    L4["src/app/api/tools/rag-*, marketing, doc, parse, voice, brand"]
    L5["src/lib/agent/imageGenerator.ts & whatsapp/handlers.ts"]
    L6["backend/app/services/llm_providers.py (Cloud Run FastAPI)"]
  end

  WS --- WAPI
  PG --> GAPI
  AG --> OAPI
  AG --> MAPI
  WF --> WFAPI
  OBS --> OAPI2
  LEG --> L1 & L2 & L3 & L4 & L5 & L6
```

**Orphaned Modules (zero non-test imports in `src/`):**

- `src/lib/agent/rag/docVersioning.ts` (only `tests/phase2-platform.test.ts`)
- `src/lib/agent/mcp/client.ts` (`callAllowlistedMcpServer` has 0 callers anywhere; `validateRemoteMcpEndpoint` only in `tests/phase3-agentic.test.ts`)
- `src/lib/observability/metrics.ts` (only `tests/phase5-governance.test.ts`)
- `src/app/api/evals/run/route.ts` (0 callers in `src/`)

**Enforced vs Unenforced Feature Flags (`src/lib/system/settings.ts:52-63`):**

- **Enforced (3/10):** `playground` (`api/gateway/chat/route.ts:37`), `agent_studio` (`api/orchestrator/run/route.ts:24`), `workflow_studio` (`api/workflows/run/route.ts:24`).
- **Unenforced (7/10):** `workspace_os`, `mcp_hub`, `eval_studio`, `model_lab`, `security_lab`, `observability`, `dark_mode`.

---

## 3. Module-by-Module Functionality Assessment (All 14 Original Modules)

| #   | Module                        | Status                             | Verified Reality                                                                                                                                                                                                 | Key Gaps                                                                                                                                                                                                                                                                                                                                                                                                               |
| --- | ----------------------------- | ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 01  | **Universal AI Playground**   | **Partial (Beta)**                 | `/workspace/playground` calls `/api/gateway/chat` with `temperature`, `topP`, `maxTokens`, `jsonMode`, `isConfidential`, sequential 2-model compare, JSON export, PII redaction.                                 | No streaming (SSE) in gateway/playground, no multimodal input, no conversation/usage history persistence, no context-window tracker, no per-user latency chart.                                                                                                                                                                                                                                                        |
| 02  | **Enterprise Knowledge Hub**  | **Partial (Existing RAG)**         | Legacy `/tools/rag-sandbox` has hybrid BM25 + vector search, ACL tags, citations, multi-format parsing, `evalRunner` (Hit/Recall/MRR/nDCG/Context Precision).                                                    | **Decoupled from Enterprise Workspaces** (`rag_workspaces` has no `workspaceId`/`orgId` FK to `workspaces`). `docVersioning.ts` is orphaned. No reranking, HyDE, contextual retrieval, GraphRAG, Agentic RAG, or automated retention deletion.                                                                                                                                                                         |
| 03  | **AI Agent Studio**           | **Partial (Beta)**                 | `/workspace/agents` has 10 templates, tool allowlist checkboxes, `maxSteps`/`tokenBudget` sliders, `confidentialOnly`, export JSON, deterministic 0-token workers + single LLM synthesis call + verifier.        | **UI omits `suppliedHtml`/`suppliedUrl`/`suppliedCsv` inputs** (making `audit_seo_html` & `audit_invoice_csv` checkboxes dead in UI). No saved agents, no versioning, no import button, no execution history, no long-term memory, no iterative ReAct tool-calling loop, HITL bypassable via request payload.                                                                                                          |
| 04  | **Visual Workflow Studio**    | **Incomplete / Stubs**             | `/workspace/workflows` renders `@xyflow/react` DAG with Kahn topological validator, template loader, add-node button, export JSON, retries + exponential backoff.                                                | **Read-only graph** (no `onNodesChange`/`onEdgesChange`/`onConnect`, cannot drag/connect/configure/delete nodes). `loop` is a no-op stub; `conditional` does not branch; `http_request` always fails; `notification` is draft-only; `mcp_tool` breaks non-BM25 tool schemas; global `error_handler` ignores edges; **cross-tenant `idempotencyStore` leak**; no checkpoint persistence.                                |
| 05  | **Multi-Agent Intelligence**  | **Minimal Prototype**              | Bounded supervisor → deterministic workers → compaction → 1 synthesis LLM call → deterministic verifier.                                                                                                         | Single linear pipeline (no parallel workers, no agent handoffs, no A2A protocol, no dynamic task decomposition, no collaborative planning, no persistent shared task state).                                                                                                                                                                                                                                           |
| 06  | **Universal LLM Gateway**     | **Partial (Strongest New Module)** | Clean free-tier registry (Groq, Gemini, Cloudflare text, OpenRouter `:free`), cooldown checks, confidential gate, `shadowCostUsd`, `reserveModelCall()` in `src/lib/ai/gateway/`.                                | **Bypassed by all 14 legacy AI routes**; `actualCostUsd: 0` hardcoded; Cloudflare text returns no `usage` (0 tokens tracked); `rpm`/`tpm` un-enforced; shared provider-level `getTokenCount()` cross-blocks sibling Groq models; unawaited Redis writes (`void recordProviderTokens`, `void tripModelCooldown`); OpenRouter missing `provider.data_collection: 'deny'`; no streaming, semantic cache, or prefix cache. |
| 07  | **MCP Integration Hub**       | **Partial Prototype**              | Stateless JSON-RPC 2.0 server at `GET/POST /api/mcp` reusing `zod@4` `z.toJSONSchema()`. Public unauthenticated callers limited to zero-cost read-only tools.                                                    | `notifications/initialized` returns `-32601` (breaks standard MCP client handshakes); `prompts/get` ignores `params.arguments`; `failClosed: false` rate limit; `mcp/client.ts` is **orphaned** (0 prod callers), reads unbounded `res.text()` before byte-size check, and does not use existing `pinnedAddressLookup` against DNS rebinding.                                                                          |
| 08  | **Document Intelligence**     | **Existing Tool (Unchanged)**      | Existing `/tools/doc-studio` & `/tools/invoice-auditor` + FastAPI `doc_builders.py` / `file_parser.py` remain intact.                                                                                            | No enterprise workspace tenancy, no unified invoice/catalogue JSON+CSV extraction pipeline with human correction workflow or confidence scores inside `/workspace`.                                                                                                                                                                                                                                                    |
| 09  | **AI Evaluation Studio**      | **Minimal (Client-Only UI)**       | `/workspace/evals` runs `runGoldenEvaluation` in browser (Hit Rate@5, Recall, MRR, nDCG@5, Context Precision).                                                                                                   | **Never calls `POST /api/evals/run`**. No LLM-as-a-judge, pairwise compare, rubric scoring, faithfulness/answer-relevance suites in Studio, trajectory evals, A/B experiments, prompt versioning, or saved golden datasets.                                                                                                                                                                                            |
| 10  | **AI Security & Governance**  | **Partial**                        | `piiGuard.ts` (Luhn, Verhoeff Aadhaar, API keys, PAN, SSN, phone, email option, injection regexes), `redTeam.ts` (7-probe 0-token suite + OWASP matrix), CSP headers, hardened widget CORS, SHA-256 audit chain. | `SecurityLabView` runs client-only. `OWASP_LLM_CONTROLS` overstates `LLM10` & `LLM03` as `mitigated` despite legacy routes bypassing `ALLOW_PAID_INFERENCE` and unpinned `requirements.txt`. Missing content moderation pipeline, data poisoning tests, and `script-src 'unsafe-inline'` remains.                                                                                                                      |
| 11  | **AI Observability & FinOps** | **Incomplete (P1 Gaps)**           | `/workspace/observability` fetches live Redis/local provider request & token counts.                                                                                                                             | **Hardcoded `actualCostUsd: 0`**, **currency bug (`₹` + USD value)**, **no admin RBAC** (`requireActiveUser` exposes global infra state), `metrics.ts` (P50/P95/P99, TTFT) is orphaned, `storageMode` falsely reports `'redis'` when Redis is configured but unreachable, no traces/Prometheus `/metrics`/queue depth/error breakdown.                                                                                 |
| 12  | **Enterprise Workspace**      | **Partial (Backend-Heavy)**        | `/api/workspaces/**` implements org+workspace creation, 4-role RBAC, member CRUD, SHA-256 audit chain, deny-by-default Firestore rules & composite indexes.                                                      | **No Workspace UI management controls** (`/workspace` is mostly static link cards with stale "Upcoming Phase 2-6" copy!). No `deleteWorkspace`, no adding workspaces to an existing org, non-transactional audit/member writes, `audit` query capped at first 200 entries (`asc`), admin can remove peer admin, unverified `userId`/`email` member inserts, no SSO/SCIM/data export/deletion.                          |
| 13  | **AI Model Engineering Lab**  | **Calculator / Simulation Only**   | `/workspace/model-lab` honestly labels tokenizer preview as `Approximate` and vLLM batching/PagedAttention as `Simulation Only`; includes VRAM & GPU-vs-API calculators + `docker-compose.local.yml`.            | No real local inference hook, no real LoRA/quantization/distillation/GGUF benchmark runner, no actual vLLM/Ollama health check. `docker-compose.local.yml` binds unauthenticated services to `0.0.0.0` with `:latest` tags and no `prometheus.yml`.                                                                                                                                                                    |
| 14  | **Deployment & Reliability**  | **Partial (Docs Thin)**            | Reproducible CI (web + backend + Playwright), Cloud Run scale-to-zero (`min-instances 0`, `max-instances 5`), `deploy-firestore.yml` fixed to deploy indexes + rules.                                            | No staging CD workflow (deploy workflows trigger only on `main`), no `/metrics` or readiness probe for Redis/Firebase, no automated rollback/canary/shadow traffic/drift detection/DR verification, docs are 12–30 line summaries.                                                                                                                                                                                     |

---

## 4. Security, Privacy, Cost & Architecture Findings (Exact `file:line` Evidence)

### P0 — Critical Blockers (Must Fix Before Any Production / Multi-User Launch)

| ID       | Area                 | File & Line                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Finding & Root Cause                                                                                                                                                                                                                                                | Impact & Reproduction                                                                                                                                                                                                                                                                             | Recommended Fix & Regression Test                                                                                                                                                                                                                                                                     | Zero-Cost?   |
| -------- | -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| **F-01** | **Cost / ₹0 Lock**   | All 14 legacy paths (see `rg` evidence in Section 6): `backend/app/services/llm_providers.py:124,188`, `src/lib/ai/responder.ts:170,197`, `src/lib/demo/providers.ts:31,110`, `src/lib/agent/llmRouter.ts:98,183`, `src/app/api/tools/{rag-chat,rag-widget-chat,rag-search,rag-embed,voice-transcribe,marketing-run,doc-structure,parse-file,brand-snapshot}/route.ts`, `src/lib/agent/imageGenerator.ts:72,172`, `src/lib/whatsapp/handlers.ts:196,241,334,352,425` | `ALLOW_PAID_INFERENCE`, `isApprovedFreeModel()`, and `reserveModelCall()` are **only enforced in `src/lib/ai/gateway/`**. Every legacy route calls `reserveProviderCall()` (or nothing in FastAPI!) directly without checking model allowlists or `isConfidential`. | If any legacy env var (`GROQ_MODEL`, `OPENROUTER_MODEL`, etc.) is set to a paid model, or a key is linked to a billed project, **paid inference runs silently** with zero `ALLOW_PAID_INFERENCE=false` block. FastAPI backend has zero free-only lock or `ALLOW_PAID_INFERENCE` env check at all. | Funnel every call through a shared `assertApprovedFreeModel()` check in Node AND add matching `ALLOW_PAID_INFERENCE` + allowlist guard in `backend/app/services/llm_providers.py`. **Test:** unit tests verifying every route/provider rejects unknown/paid models when `ALLOW_PAID_INFERENCE=false`. | **Yes (₹0)** |
| **F-02** | **Tenant Isolation** | `src/lib/workflows/engine.ts:14-15, 194-199, 379, 410`                                                                                                                                                                                                                                                                                                                                                                                                               | `idempotencyStore` is a module-global `Map<string, WorkflowRunResult>` keyed strictly by raw `params.idempotencyKey` — **no `userId` or `workspaceId` prefix**.                                                                                                     | User A submits workflow with `idempotencyKey: "weekly-brief"`. User B (different tenant) submits `"weekly-brief"` on the same warm instance → **receives User A's cached `finalOutput`, `nodeLogs`, and private input excerpts** with `deduplicated: true`.                                       | Key by `${userId}:${workspaceId ?? 'personal'}:${idempotencyKey}` and move receipts to Upstash Redis with TTL (plus fail-closed if missing in prod). **Test:** two distinct `userId`s sending identical `idempotencyKey` must execute independently and never leak output.                            | **Yes (₹0)** |

### P1 — High Severity (Fix Before Staging Pilot)

| ID       | Area                                | File & Line                                                                                                                                                                                                                              | Finding & Root Cause                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | Impact & Reproduction                                                                                                                                                                                                                                     | Recommended Fix & Regression Test                                                                                                                                                                                                                                                                                                              | Zero-Cost?   |
| -------- | ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| **F-03** | **AuthZ / HITL Bypass**             | `src/lib/agent/orchestrator/engine.ts:182`, `src/lib/workflows/engine.ts:267`                                                                                                                                                            | Both HITL gates accept `approvalDecision: 'approved'` straight from the untrusted client request JSON with **zero server-side pending-approval checkpoint lookup or reviewer authorization**.                                                                                                                                                                                                                                                                                                                           | First-call bypass: caller sends `{ task: "delete user records", approvalDecision: "approved" }` on initial POST → HITL gate is completely skipped! On resume, `workflows/engine.ts` also re-runs all upstream nodes from node 0 (duplicate side effects). | Persist `pending_approvals` in Firestore/Redis with `runId`, `workspaceId`, `requestedBy`, `status`, and compacted state; require a separate `POST .../approve` endpoint checking `reviewerRole` & `runId`. **Test:** initial `POST` with `approvalDecision: 'approved'` must still pause unless a valid server-issued pending `runId` exists. | **Yes (₹0)** |
| **F-04** | **AuthZ / Info Disclosure**         | `src/app/api/observability/snapshot/route.ts:11-31`                                                                                                                                                                                      | Uses `requireActiveUser(req)` instead of `requireAdmin(req)` while returning global platform provider counts, Redis/QStash status, and daily aggregate utilization across all users.                                                                                                                                                                                                                                                                                                                                    | Any free signed-in user calls `GET /api/observability/snapshot` and enumerates platform infrastructure config, remaining global free quota, and maintenance state.                                                                                        | Restrict global snapshot to `requireAdmin(req)` (or return scoped workspace-only metrics for regular users). **Test:** non-admin user gets `403`, admin gets `200`, unauthenticated gets `401`.                                                                                                                                                | **Yes (₹0)** |
| **F-05** | **Cost Integrity**                  | `src/app/api/observability/snapshot/route.ts:24`, `src/lib/ai/gateway/execute.ts:41, 343`, `src/lib/agent/orchestrator/engine.ts:337`, `src/lib/workflows/engine.ts:404`, `src/components/features/governance/ObservabilityView.tsx:105` | `actualCostUsd: 0` is **hardcoded** in all 4 backend files even if `ALLOW_PAID_INFERENCE=true`. Worse, `ObservabilityView.tsx:105` renders `₹{data.actualCostUsd}` (INR symbol attached to a USD field).                                                                                                                                                                                                                                                                                                                | Misleading FinOps dashboard: flipping `ALLOW_PAID_INFERENCE=true` still displays `₹0` actual spend.                                                                                                                                                       | Compute `actualCostUsd` as `null` / `'untracked-paid'` (or estimate from pricing table) when `!isFreeOnlyMode()`, return `currency` explicitly, and fix UI label/symbol. **Test:** when `ALLOW_PAID_INFERENCE=true`, response must NOT assert hardcoded `actualCostUsd: 0`.                                                                    | **Yes (₹0)** |
| **F-06** | **Env Fail-Closed Bug**             | `src/lib/env.ts:44-52`                                                                                                                                                                                                                   | If **any single env var** fails Zod validation (e.g., typo in `DEMO_GLOBAL_DAILY_LIMIT`), `getServerEnv()` catches the error and returns `serverEnvSchema.parse({})`, **silently wiping ALL configured secrets/URLs**.                                                                                                                                                                                                                                                                                                  | One bad numeric env var disables Redis URL, Firebase Admin credentials, and API keys silently across the process.                                                                                                                                         | Parse field-by-field or fail fast at startup (or log exact invalid keys and preserve valid keys). **Test:** invalid `DEMO_GLOBAL_DAILY_LIMIT` must not wipe `GROQ_API_KEY` or `UPSTASH_REDIS_REST_URL`.                                                                                                                                        | **Yes (₹0)** |
| **F-07** | **Privacy / Data Handling**         | `src/lib/ai/gateway/modelRegistry.ts:137`, `src/lib/security/providerBudget.ts:54`, `src/lib/ai/gateway/execute.ts:276-288`                                                                                                              | `openrouter/free` is labeled `trainsOnData: false`, **yet `execute.ts` never sends `provider: { data_collection: 'deny' }`** (OpenRouter's meta-router can route `:free` prompts to third-party endpoints that train on or log data). Additionally, `workflows/engine.ts:155-161` never passes `isConfidential` to `executeGatewayChat`, and `orchestrator/engine.ts:256` never runs `redactPiiText` on `agent.instructions`.                                                                                           | Confidential prompts marked `isConfidential: true` may route to data-collecting third-party free endpoints via `openrouter/free`, or leak via workflow AI nodes / agent instructions.                                                                     | Send `provider: { data_collection: 'deny' }` on OpenRouter requests (or mark `openrouter/free` `trainsOnData: true` conservatively), propagate `isConfidential` in workflows, and redact PII from `agent.instructions`. **Test:** confidential request verifies OpenRouter payload includes `data_collection: 'deny'` or excludes it.          | **Yes (₹0)** |
| **F-08** | **Budget / Quota Bypass**           | `src/lib/ai/gateway/execute.ts:202-206, 318, 348-353`, `src/lib/security/providerBudget.ts:289-324, 605`                                                                                                                                 | (1) `callCloudflareText` never parses/returns `usage` → records `0` tokens forever. (2) `recordProviderTokens` and `tripModelCooldown` are fire-and-forget (`void ...`) and can be killed before completing on serverless. (3) `reserveModelCall` checks shared provider-level `getTokenCount(provider, day)` (`line 605`), so exhausting 200K tokens on Groq `gpt-oss-120b` blocks sibling Groq models. (4) `rpm`/`tpm` quotas are declared but never enforced. (5) Check-then-increment token race under concurrency. | Token budgets are inaccurate on Cloudflare, lost on serverless termination, race-prone under concurrent load, and falsely trip sibling Groq models.                                                                                                       | Await Redis writes (with tight `1.5s` timeout), estimate Cloudflare tokens when `usage` is absent, track per-model token keys `model-tokens:${provider}:${model}:${day}`, and enforce sliding-window RPM/TPM checks. **Test:** Cloudflare call increments estimated tokens; Groq sibling model stays available after one model hits 200K TPD.  | **Yes (₹0)** |
| **F-09** | **DoS / OOM (MCP Client)**          | `src/lib/agent/mcp/client.ts:88-95`                                                                                                                                                                                                      | Calls `await res.text()` to buffer the **entire response** into memory **before** checking `Buffer.byteLength(rawText, 'utf8') > MAX_REMOTE_RESPONSE_BYTES`. Also ignores `pinnedAddressLookup` (`src/lib/demo/urlSafety.ts:148-153`), leaving DNS rebinding TOCTOU.                                                                                                                                                                                                                                                    | A compromised/malicious allowlisted MCP server returning a 500 MB stream can OOM the serverless function.                                                                                                                                                 | Read response incrementally via `res.body.getReader()` stopping at `128 KB`, validate `Content-Type: application/json`, validate JSON-RPC envelope, and pin resolved IP via `https.request` + `pinnedAddressLookup`. **Test:** streaming >128 KB body aborts immediately without buffering.                                                    | **Yes (₹0)** |
| **F-10** | **Missing Rate Limits & Fail-Open** | `src/app/api/mcp/route.ts:37`, `src/app/api/evals/run/route.ts:29`, `src/app/api/workspaces/[workspaceId]/members/route.ts:42,93`, `src/app/api/workspaces/[workspaceId]/route.ts:36`                                                    | `POST /api/mcp` sets `failClosed: false` (fails open during Redis outage) and has no `isAllowedOrigin` check (note: intentional for non-browser MCP clients, but should still rate-limit fail-closed!). `/api/evals/run`, member CRUD, and workspace `PATCH` have **no rate limit** at all.                                                                                                                                                                                                                             | Abuse during Redis outage on `/api/mcp`, or CPU DoS via repeated 50 KB corpus × 20 case requests to `/api/evals/run`.                                                                                                                                     | Switch `POST /api/mcp` to `failClosed: true` in prod (or strict per-IP cap) and add `checkRateLimit` on `/api/evals/run` and workspace mutation routes. **Test:** Redis outage returns `429`/`503` on `/api/mcp` when `failClosed: true`.                                                                                                      | **Yes (₹0)** |
| **F-11** | **RBAC & Atomicity**                | `src/lib/workspace/store.ts:118, 190, 215-290`, `src/app/api/workspaces/[workspaceId]/members/route.ts:71-78, 122`                                                                                                                       | (1) `maxMembers` quota check (`members/route.ts:73`) runs **outside** a Firestore transaction (TOCTOU bypass under concurrent POSTs). (2) `DELETE` member (`members/route.ts:119`) only checks `members:manage`, allowing an `admin` to remove another `admin`! (3) `appendWorkspaceAuditLog` runs **outside** the mutation transaction and silently swallows errors (`auditLog.ts:138-141`). (4) `listWorkspaceAuditEntries` uses `.orderBy('seq','asc').limit(200)` (hides entries >200!).                            | Concurrent invites bypass plan limit; peer admins can remove each other; failed audit writes leave mutations unlogged; audit UI freezes at first 200 records.                                                                                             | Wrap member add/remove + quota check + audit append in one Firestore transaction; enforce `ROLE_RANK[actor] > ROLE_RANK[target]` on delete; add cursor pagination (`startAfter`) and tail verification to audit logs. **Test:** concurrent member adds at limit `3` admit only `3`; admin cannot remove peer admin.                            | **Yes (₹0)** |
| **F-12** | **Firestore Rules Untested**        | `tests/firestore-rules.emulator.test.ts:1-89`                                                                                                                                                                                            | Phase 1 added 4 new collections (`orgs`, `workspaces`, `workspace_members`, `workspace_audit_logs`) to `firestore.rules:136-147`, **with zero emulator tests verifying them**.                                                                                                                                                                                                                                                                                                                                          | Rules changes rely solely on manual inspection; regressions won't be caught by the emulator suite.                                                                                                                                                        | Add emulator test cases asserting deny read/write for anon, owner, member, and non-member on all 4 new collections.                                                                                                                                                                                                                            | **Yes (₹0)** |

### P2 — Medium Severity (Functional Accuracy, Gaps & Maintainability)

| ID       | Area                              | File & Line                                                                                                                                                                        | Finding                                                                                                                                                                                                                                                                                                                                                                                                      | Impact & Fix                                                                                                                                                                                                             |
| -------- | --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **F-13** | **MCP Protocol Compat**           | `src/lib/agent/mcp/server.ts:77-107, 214-235`                                                                                                                                      | `notifications/initialized` returns `-32601 Method not found` instead of HTTP `202` no-body notification handling; `prompts/get` ignores `params.arguments`; no JSON-RPC batch array support; no `Mcp-Protocol-Version` header validation.                                                                                                                                                                   | Standard MCP clients (Cursor, Claude Desktop, Inspector) fail handshake after `initialize`. Add notification handling (`!('id' in msg)` → `202`), validate/interpolate prompt arguments, and negotiate protocol version. |
| **F-14** | **Workflow Engine Stubs**         | `src/lib/workflows/engine.ts:72-133, 217, 306-324`                                                                                                                                 | `loop` is a no-op string formatter; `conditional` evaluates `matched` then executes ALL nodes linearly anyway; `http_request` always fails; `notification` is draft-only; `mcp_tool` hardcodes `{ text }` (breaks `audit_seo_html` & `audit_invoice_csv`); `hasErrorHandler` is global rather than edge-scoped.                                                                                              | Misleads users expecting functional branching/loops/tools. Label non-implemented nodes clearly in UI or implement edge-aware branching, bounded subgraph loop execution, and schema-matched tool inputs.                 |
| **F-15** | **UI/Backend Disconnection**      | `src/components/features/workflows/WorkflowStudioView.tsx:198`, `AgentStudioView.tsx`, `EvaluationStudioView.tsx:45`, `SecurityLabView.tsx:24`, `src/app/workspace/page.tsx:87-99` | `<ReactFlow>` lacks `onNodesChange`/`onEdgesChange`/`onConnect` (read-only); `WorkflowStudioView:129` generates fresh `Date.now()` idempotency keys per click (breaks double-click dedup); `AgentStudioView` lacks HTML/URL/CSV fields and Import; `EvaluationStudioView` & `SecurityLabView` never call `/api/evals/run`; `/workspace/page.tsx` still displays stale _"Upcoming Phase 2–6 Modules"_ notice. | Wire real editing handlers, stable idempotency keys until input changes, HTML/URL/CSV inputs in Agent Studio, API wiring for Eval/Security labs, and update `/workspace/page.tsx` copy.                                  |
| **F-16** | **Observability Truthfulness**    | `src/lib/security/providerBudget.ts:520`                                                                                                                                           | `getProviderBudgetSnapshot()` derives `storageMode: 'redis'` purely from env var presence — **even when Redis is unreachable and counts actually fell back to `local-fallback`**.                                                                                                                                                                                                                            | Operators think distributed caps are active during a Redis outage. Track last Redis read/write health timestamp per request and return `redis-degraded` / `local-fallback`.                                              |
| **F-17** | **Orphaned Modules & Dead Flags** | `src/lib/agent/rag/docVersioning.ts`, `src/lib/agent/mcp/client.ts`, `src/lib/observability/metrics.ts`, `src/lib/system/settings.ts:52-63`                                        | Three library modules + `/api/evals/run` have 0 production callers; 7 of 10 `EnterpriseFeatureFlagId` flags are never checked in routes/pages.                                                                                                                                                                                                                                                               | Wire or mark explicitly as library-only experimental code; enforce all 10 feature flags server-side consistently.                                                                                                        |
| **F-18** | **Docker Lab Hardening**          | `docker-compose.local.yml:30-67`                                                                                                                                                   | All ports bind to `0.0.0.0` (not `127.0.0.1`), hardcoded DB password `astras_local_dev_only`, `:latest` image tags on `ollama`/`prometheus`/`grafana`, missing `prometheus.yml` (and no `/metrics` endpoint in app), no memory limits.                                                                                                                                                                       | Bind ports to `127.0.0.1:...`, pin digests/versions, add `mem_limit`, provide `prometheus.yml` or remove unused profile until `/metrics` exists.                                                                         |
| **F-19** | **Unverified Member Add**         | `src/lib/workspace/types.ts:99-103`, `store.ts:215-258`                                                                                                                            | `POST /api/workspaces/[id]/members` accepts any arbitrary `userId` and `email` without verifying the account exists in Firebase Auth or issuing an invite acceptance flow.                                                                                                                                                                                                                                   | Typos or malicious IDs create ghost memberships / PII records. Look up `auth.getUserByEmail()` or implement invite tokens.                                                                                               |
| **F-20** | **Docs Depth & Accuracy**         | `docs/*.md` (612 total lines across 19 files)                                                                                                                                      | Many required docs are 11–25 line outlines (`KNOWN_LIMITATIONS.md`: 11L, `IMPLEMENTATION_ROADMAP.md`: 12L, `OPERATIONS_GUIDE.md`: 15L, `DISASTER_RECOVERY.md`: 17L, `TEST_STRATEGY.md`: 17L, `AI_EVALUATION_GUIDE.md`: 19L), and `CONCEPT_COVERAGE_160.md` (88L) does **not** list all 160 concepts individually.                                                                                            | Expand operational/DR/threat-model docs with real runbooks and commit a true 160-row table.                                                                                                                              |

### P3 — Low Severity / Polish & Supply Chain Hygiene

| ID       | Area                                    | File & Line                               | Finding                                                                                                                                                                                                                              |
| -------- | --------------------------------------- | ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **F-21** | **Unpinned Python Deps**                | `backend/requirements.txt:1-13`           | Uses open ranges (`>=0.115.0,<1.0.0`), no lockfile/hashes, and CI (`ci.yml:80`) runs no `pip-audit`.                                                                                                                                 |
| **F-22** | **CSP `unsafe-inline`**                 | `next.config.mjs:6,28`                    | `script-src` includes `'unsafe-inline'` (no nonce middleware). Standard Next.js trade-off, worth documenting explicitly.                                                                                                             |
| **F-23** | **Dark Mode Missing**                   | `src/` (`0` `dark:` classes)              | Master spec Section 8 requests light & dark modes; only Aurora Porcelain light mode exists today (`dark_mode` flag is unused).                                                                                                       |
| **F-24** | **Stale `LLM03`/`LLM10` Labels**        | `src/lib/security/redTeam.ts:56,100`      | Marks `LLM03` & `LLM10` as `'mitigated'` despite unpinned Python ranges and 14 legacy AI paths bypassing `ALLOW_PAID_INFERENCE`. Downgrade to `'partial'` until F-01 & F-21 are fixed.                                               |
| **F-25** | **Cloud Run `--allow-unauthenticated`** | `.github/workflows/deploy-backend.yml:45` | Relies purely on `X-Internal-Secret` (`backend/app/core/security.py:96-110`), which is **good when set** (fails closed with `503` if missing in prod), but exposes endpoint surface publicly (cold-start/DoS budget risk if abused). |

### Verified Security Strengths (Working Properly)

- `src/app/api/tools/rag-widget-chat/route.ts:52-118`: Sprint 1 CORS fix is genuine — `OPTIONS` no longer reflects arbitrary origins; empty `allowedOrigins` restricts browser `POST` calls to `SELF_ORIGINS`.
- `src/lib/demo/urlSafety.ts:46-146`: Solid IPv4/IPv6 private, link-local, metadata, hex-mapped IPv6, and dual-stack DNS validation (blocks all records unless every IP is public).
- `firestore.rules:83-152`: Strong deny-by-default rules (`list: false`, client writes disabled everywhere, new Phase 1 collections locked to Admin SDK).
- `backend/app/core/security.py:96-110`: Constant-time `hmac.compare_digest` on `X-Internal-Secret` and fails closed with `503` if unset outside dev.
- `src/lib/workspace/auditLog.ts:25-84`: Deterministic SHA-256 chain computation and verification (tamper/gap/reorder detection verified by unit tests).
- `src/app/layout.tsx:156`: Exactly **1** `<main>` landmark across `src/`.
- `src/lib/security/rateLimit.ts:90-114`: Atomic Redis Lua script (`CHECK_RATE_LIMIT_LUA`) prevents incrementing past `max_req` and repairs missing TTLs (`-1`).
- `npm audit --audit-level=low` on `staging`: **0 vulnerabilities** across both production and dev dependencies.

---

## 5. Complete 160-Concept Audit Matrix (Individual Coverage & Exact %)

**Legend:**

- `VERIFIED` = Real, wired end-to-end code + automated test/CI evidence (0 P0/P1 blockers invalidating it)
- `UNVERIFIED` = Implemented in code, but needs live staging acceptance, emulator test, or has a P1/P2 gap
- `LAB` = Local math calculator or Docker Compose profile
- `SIM` = Explicitly labeled educational simulation
- `PLANNED` = Missing, stubbed, or orphaned helper with zero production callers
- `BLOCKED` = Blocked by ₹0 serverless / GPU hardware constraints

### Backend Engineering (1–20)

| #   | Concept           | Status       | Evidence / Audit Note                                                   |
| --- | ----------------- | ------------ | ----------------------------------------------------------------------- |
| 1   | HTTP & REST       | `VERIFIED`   | Next.js App Router + FastAPI routers                                    |
| 2   | API Design        | `VERIFIED`   | Zod + Pydantic schemas, consistent status codes                         |
| 3   | JWT/OAuth         | `UNVERIFIED` | Firebase Auth verified in code; live staging pass pending               |
| 4   | PostgreSQL        | `LAB`        | Only in optional `docker-compose.local.yml` `lab` profile               |
| 5   | Indexes           | `UNVERIFIED` | `firestore.indexes.json` + deploy workflow fixed; live deploy pending   |
| 6   | Transactions      | `UNVERIFIED` | Used in `auditLog.ts` & `previews`; missing on member CRUD (`store.ts`) |
| 7   | Redis Caching     | `UNVERIFIED` | Upstash REST + Lua verified in code; live test skipped locally          |
| 8   | Rate Limiting     | `VERIFIED`   | `rateLimit.ts` atomic Lua (note F-10 gaps on new routes)                |
| 9   | Message Queues    | `UNVERIFIED` | QStash wired for WhatsApp; optional/unconfigured locally                |
| 10  | Background Jobs   | `UNVERIFIED` | `/api/jobs/whatsapp-process` exists; live staging check pending         |
| 11  | Webhooks          | `UNVERIFIED` | `/api/webhooks/whatsapp-rag`; live Meta verification pending            |
| 12  | Idempotency       | `UNVERIFIED` | Redis AI quota idempotency strong; workflow cache has **F-02 leak**     |
| 13  | Retries & Backoff | `VERIFIED`   | `workflows/engine.ts:326-347` bounded exponential backoff               |
| 14  | Timeouts          | `VERIFIED`   | `AbortSignal.timeout` + `httpx.Timeout` across routes                   |
| 15  | WebSockets/SSE    | `VERIFIED`   | SSE in `/api/ask` & `/api/tools/rag-chat` (not in `/api/gateway/chat`)  |
| 16  | Docker            | `UNVERIFIED` | `backend/Dockerfile` + `docker-compose.local.yml` (F-18 issues)         |
| 17  | CI/CD             | `VERIFIED`   | `ci.yml` passes (5 consecutive green runs; no staging CD)               |
| 18  | Logging           | `UNVERIFIED` | Structured AI telemetry + Sentry; no log aggregation/retention proof    |
| 19  | Metrics           | `PLANNED`    | No `/metrics` / Prometheus exporter; `metrics.ts` orphaned              |
| 20  | Load Balancing    | `PLANNED`    | Managed implicitly by Cloud Run/Vercel; no active LB config             |

### LLM Engineering (21–40)

| #   | Concept                  | Status       | Evidence / Audit Note                                               |
| --- | ------------------------ | ------------ | ------------------------------------------------------------------- |
| 21  | Tokenization             | `LAB`        | Approximate preview only (`calculators.ts:15-38`)                   |
| 22  | Transformers             | `PLANNED`    | No transformer architecture module                                  |
| 23  | Self-Attention           | `PLANNED`    | No interactive self-attention visualizer                            |
| 24  | Context Window           | `UNVERIFIED` | Registry metadata + compaction caps; no live Playground counter     |
| 25  | KV Cache                 | `LAB`        | Formula estimator in `calculators.ts:62` (not live engine)          |
| 26  | Temperature/Top-p        | `VERIFIED`   | `/workspace/playground` → `execute.ts`                              |
| 27  | System Prompts           | `VERIFIED`   | Configurable in Playground & Agent Studio                           |
| 28  | Few-Shot Prompting       | `PLANNED`    | No structured few-shot template editor                              |
| 29  | Structured Outputs       | `VERIFIED`   | `jsonMode` in gateway + Zod schemas                                 |
| 30  | Function Calling         | `PLANNED`    | Deterministic tool pre-planning only; no native LLM tool-call loop  |
| 31  | Reasoning Models         | `UNVERIFIED` | `gpt-oss-120b` / `high` tier registered; live key test pending      |
| 32  | Prompt Caching           | `PLANNED`    | No provider prefix caching headers/API used                         |
| 33  | Token Pricing            | `LAB`        | `shadowInputUsdPerM` estimates in `modelRegistry.ts` (static table) |
| 34  | Hallucinations           | `UNVERIFIED` | Deterministic `citationVerifier.ts` flags mismatches (heuristic)    |
| 35  | Multimodal Input         | `UNVERIFIED` | Legacy Voice/Image/Doc tools exist; missing in Playground           |
| 36  | Streaming                | `UNVERIFIED` | Legacy `/api/ask` & `rag-chat` stream; gateway does not             |
| 37  | Fine-Tuning vs Prompting | `PLANNED`    | Docs mention only; no interactive comparison/lab                    |
| 38  | LoRA                     | `BLOCKED`    | Requires GPU hardware outside ₹0 cloud stack                        |
| 39  | Quantization             | `LAB`        | VRAM math calculator for FP16/INT8/INT4 (`calculators.ts`)          |
| 40  | Distillation             | `BLOCKED`    | Requires GPU training outside ₹0 cloud stack                        |

### RAG Engineering (41–60)

| #   | Concept              | Status       | Evidence / Audit Note                                          |
| --- | -------------------- | ------------ | -------------------------------------------------------------- |
| 41  | Embeddings           | `UNVERIFIED` | `gemini-embedding-001` in legacy RAG (bypasses F-01 check)     |
| 42  | Cosine Similarity    | `VERIFIED`   | `rag/rrf.ts` L2 normalize & cosine (unit tested)               |
| 43  | Chunking             | `VERIFIED`   | `ragEngine.ts` chunker (unit tested)                           |
| 44  | Vector Databases     | `UNVERIFIED` | Firestore vector store configured; live index test pending     |
| 45  | pgvector             | `LAB`        | Optional `docker-compose.local.yml` image only (unused by app) |
| 46  | HNSW Index           | `PLANNED`    | Firestore uses `flat: {}` index (`firestore.indexes.json:28`)  |
| 47  | Metadata Filters     | `UNVERIFIED` | `workspaceId`/`aclTag` in `firestoreVectorStore.ts`            |
| 48  | BM25                 | `VERIFIED`   | `ragEngine.ts` lexical BM25 ranking                            |
| 49  | Hybrid Search        | `VERIFIED`   | RRF fusion of BM25 + vector (`tests/rag-phase2.test.ts`)       |
| 50  | Reranking            | `PLANNED`    | No cross-encoder or LLM reranker                               |
| 51  | Query Rewriting      | `UNVERIFIED` | Local query rewriter in legacy RAG                             |
| 52  | HyDE                 | `PLANNED`    | Not implemented                                                |
| 53  | Contextual Retrieval | `PLANNED`    | Not implemented                                                |
| 54  | Parent-Child Chunks  | `VERIFIED`   | Tested in `tests/rag-phase2.test.ts`                           |
| 55  | Document Parsing     | `UNVERIFIED` | `file_parser.py` + `parse-file/route.ts` (live check pending)  |
| 56  | Citations            | `VERIFIED`   | `citationVerifier.ts` & `citationHighlight.ts`                 |
| 57  | GraphRAG             | `PLANNED`    | Not implemented                                                |
| 58  | Agentic RAG          | `PLANNED`    | No multi-hop iterative retrieval loop                          |
| 59  | Recall@k             | `VERIFIED`   | `evalRunner.ts` (unit tested)                                  |
| 60  | MRR & nDCG           | `VERIFIED`   | `evalRunner.ts` (combined item per repo numbering)             |

### AI Agents (61–80)

| #   | Concept             | Status       | Evidence / Audit Note                                              |
| --- | ------------------- | ------------ | ------------------------------------------------------------------ |
| 61  | Tool Calling        | `UNVERIFIED` | Registry (`tools/registry.ts`) works; no native LLM tool-call loop |
| 62  | Agent Loop          | `UNVERIFIED` | Linear bounded supervisor pipeline (not iterative ReAct loop)      |
| 63  | ReAct               | `PLANNED`    | No Reason+Act+Observe LLM cycle                                    |
| 64  | Planning            | `UNVERIFIED` | Deterministic rule-based tool planner (`engine.ts:62-95`)          |
| 65  | Reflection          | `PLANNED`    | No self-critique/retry-synthesis loop                              |
| 66  | Short-Term Memory   | `PLANNED`    | Stateless single-turn requests                                     |
| 67  | Long-Term Memory    | `PLANNED`    | No persistent agent memory store                                   |
| 68  | MCP Servers         | `UNVERIFIED` | `/api/mcp` exists; fails `notifications/initialized` (**F-13**)    |
| 69  | MCP Clients         | `PLANNED`    | `mcp/client.ts` **orphaned** + **F-09** OOM bug                    |
| 70  | Context Engineering | `VERIFIED`   | `<evidence untrusted="true">` delimiters + prompt templates        |
| 71  | Context Compaction  | `VERIFIED`   | `orchestrator/compaction.ts` (unit tested)                         |
| 72  | Agent Handoffs      | `PLANNED`    | Fixed single-synthesizer pipeline                                  |
| 73  | Orchestrator-Worker | `UNVERIFIED` | Deterministic workers + 1 LLM synthesizer (no parallel workers)    |
| 74  | State & Checkpoints | `PLANNED`    | Returned inline only — **zero persistence** (**F-03**)             |
| 75  | Human in the Loop   | `UNVERIFIED` | Gate exists, **bypassable via client payload** (**F-03**)          |
| 76  | Stop Conditions     | `VERIFIED`   | `maxSteps` & `tokenBudget` enforced in `orchestrator/engine.ts`    |
| 77  | Error Recovery      | `UNVERIFIED` | Retries + global `error_handler` (ignores edges, **F-14**)         |
| 78  | Agent Frameworks    | `PLANNED`    | Custom TS only (no LangGraph integration despite spec stack list)  |
| 79  | A2A Protocol        | `PLANNED`    | Not implemented                                                    |
| 80  | Computer Use        | `BLOCKED`    | Requires isolated browser VM outside ₹0 serverless                 |

### AI Evaluations (81–100)

| #   | Concept              | Status       | Evidence / Audit Note                                            |
| --- | -------------------- | ------------ | ---------------------------------------------------------------- |
| 81  | Golden Datasets      | `UNVERIFIED` | In-browser defaults + `rag_eval_cases` (not persisted in Studio) |
| 82  | Error Analysis       | `PLANNED`    | Shows `missingTerms` only; no error taxonomy/dashboard           |
| 83  | LLM as a Judge       | `PLANNED`    | Not implemented                                                  |
| 84  | Pairwise Comparison  | `PLANNED`    | Playground side-by-side only; no judge/scoring                   |
| 85  | Rubric Scoring       | `PLANNED`    | Not implemented                                                  |
| 86  | Faithfulness         | `UNVERIFIED` | Heuristic number/date/citation check (`citationVerifier.ts`)     |
| 87  | Answer Relevance     | `PLANNED`    | Not implemented                                                  |
| 88  | Context Precision    | `VERIFIED`   | `evalRunner.ts` `avgContextPrecision` (unit tested)              |
| 89  | Context Recall       | `VERIFIED`   | `evalRunner.ts` term recall (unit tested)                        |
| 90  | Tool-Call Accuracy   | `PLANNED`    | Not implemented                                                  |
| 91  | Trajectory Evals     | `PLANNED`    | Not implemented                                                  |
| 92  | Regression Suites    | `VERIFIED`   | `tests/phase*.test.ts` + `redTeam.ts` run in CI                  |
| 93  | Evals in CI          | `VERIFIED`   | Phase 5/7 deterministic evals execute in `vitest` CI step        |
| 94  | Online Evals         | `PLANNED`    | Not implemented                                                  |
| 95  | A/B Tests            | `PLANNED`    | Not implemented                                                  |
| 96  | User Feedback        | `UNVERIFIED` | Legacy RAG feedback bar exists; none in Enterprise Workspace     |
| 97  | Tracing              | `UNVERIFIED` | `X-Request-Id` header + Sentry; no distributed OTel spans        |
| 98  | Prompt Versioning    | `PLANNED`    | Templates are static TS constants                                |
| 99  | Cost & Latency Evals | `PLANNED`    | `metrics.ts` orphaned; no eval suite runner                      |
| 100 | Red-Team Evals       | `VERIFIED`   | 7 deterministic heuristic probes (`redTeam.ts`, unit tested)     |

### AI System Design (101–120)

| #   | Concept                | Status       | Evidence / Audit Note                                                 |
| --- | ---------------------- | ------------ | --------------------------------------------------------------------- |
| 101 | Model Routing          | `UNVERIFIED` | Works in `gateway/router.ts`; **bypassed by 14 legacy routes (F-01)** |
| 102 | Fallbacks              | `VERIFIED`   | Multi-provider free fallback loop (`execute.ts:246-365`)              |
| 103 | Semantic Caching       | `PLANNED`    | Exact-match Redis cache only; no semantic embedding cache             |
| 104 | Prefix Caching         | `PLANNED`    | Not implemented                                                       |
| 105 | Token Budgets          | `UNVERIFIED` | Per-provider TPD only, Cloudflare 0-token & race bugs (**F-08**)      |
| 106 | Streaming Replies      | `UNVERIFIED` | Legacy `/api/ask` & `rag-chat` only; missing in gateway               |
| 107 | TTFT                   | `PLANNED`    | `computeTtftMs` in `metrics.ts` is **orphaned** (0 callers)           |
| 108 | Throughput & Latency   | `PLANNED`    | `computeLatencyPercentiles` in `metrics.ts` is **orphaned**           |
| 109 | LLM Gateway            | `UNVERIFIED` | New `/api/gateway/*` clean, **14 legacy routes bypass it (F-01)**     |
| 110 | Provider Rate Limits   | `UNVERIFIED` | Daily RPD caps set; **RPM/TPM not enforced (F-08)**                   |
| 111 | Batch Inference        | `PLANNED`    | Not implemented                                                       |
| 112 | Asynchronous Pipelines | `UNVERIFIED` | QStash WhatsApp job only; workflows run synchronously                 |
| 113 | Multi-Tenant Design    | `UNVERIFIED` | RBAC backend exists; **RAG decoupled & F-02 workflow leak**           |
| 114 | RAG vs Fine-Tuning     | `PLANNED`    | Conceptual docs only                                                  |
| 115 | Context Management     | `VERIFIED`   | Compaction + truncation bounds in `orchestrator`                      |
| 116 | Queue-Based Agents     | `PLANNED`    | Orchestrator executes synchronously inside HTTP request               |
| 117 | Idempotent Tools       | `UNVERIFIED` | Zero-cost tools are pure/read-only; workflow cache has **F-02**       |
| 118 | Observability          | `UNVERIFIED` | Budget counters only; **F-04 auth & F-05 hardcoded cost**             |
| 119 | Cost per Request       | `UNVERIFIED` | `shadowCostUsd` calculated; **`actualCostUsd: 0` hardcoded (F-05)**   |
| 120 | Cost Optimization      | `VERIFIED`   | Deterministic 0-token workers execute before LLM synthesis            |

### AI Security (121–140)

| #   | Concept               | Status       | Evidence / Audit Note                                                  |
| --- | --------------------- | ------------ | ---------------------------------------------------------------------- |
| 121 | Prompt Injection      | `VERIFIED`   | Heuristic scan + untrusted XML wrappers (`piiGuard.ts`)                |
| 122 | Indirect Injection    | `VERIFIED`   | Ingest scan + chunk quarantine + `<evidence untrusted="true">`         |
| 123 | Jailbreaks            | `VERIFIED`   | Heuristic role-hijack rules tested in `redTeam.ts`                     |
| 124 | OWASP LLM Top 10      | `UNVERIFIED` | Matrix exists; overstates `LLM03`/`LLM10` as `mitigated` (**F-24**)    |
| 125 | Input Guardrails      | `VERIFIED`   | Zod schemas, byte caps, Origin checks (except F-10)                    |
| 126 | Output Validation     | `VERIFIED`   | HTML sanitizer + `sandbox="allow-scripts"` (no same-origin)            |
| 127 | PII Redaction         | `VERIFIED`   | Luhn, Verhoeff Aadhaar, PAN, SSN, phone, keys (`piiGuard.ts`)          |
| 128 | Data Leakage          | `UNVERIFIED` | Confidential gate misses OpenRouter `data_collection` (**F-07**)       |
| 129 | Least-Privilege Tools | `VERIFIED`   | Explicit `allowedTools` + `exposeOverMcp` enforcement                  |
| 130 | Tool Sandboxing       | `UNVERIFIED` | Pure TS read-only tools + iframe sandbox; no OS/process sandbox        |
| 131 | Secrets Management    | `UNVERIFIED` | Env-based, never printed; `env.ts` wipe bug (**F-06**)                 |
| 132 | Agent Authorization   | `UNVERIFIED` | Per-route auth OK; **HITL approval unauthenticated/bypassable (F-03)** |
| 133 | Human Approval        | `UNVERIFIED` | Bypassable via client JSON flag (**F-03**)                             |
| 134 | RAG Access Control    | `UNVERIFIED` | `aclTag` + owner check in legacy RAG; decoupled from workspaces        |
| 135 | MCP Server Trust      | `UNVERIFIED` | `mcp/client.ts` **orphaned** + **F-09** OOM / DNS rebinding            |
| 136 | Data Poisoning        | `UNVERIFIED` | Ingest injection quarantine only; no anomaly/poisoning tests           |
| 137 | Content Moderation    | `PLANNED`    | Not implemented                                                        |
| 138 | Audit Logs            | `UNVERIFIED` | SHA-256 chain implemented; **non-atomic & 200-entry cap (F-11)**       |
| 139 | Rate-Limit Abuse      | `UNVERIFIED` | Widget CORS fixed; `/api/mcp` `failClosed: false` (**F-10**)           |
| 140 | Red Teaming           | `VERIFIED`   | 7-probe deterministic suite (not adversarial LLM red-teaming)          |

### AI Deployment (141–160)

| #   | Concept                 | Status       | Evidence / Audit Note                                                   |
| --- | ----------------------- | ------------ | ----------------------------------------------------------------------- |
| 141 | API vs Self-Hosting     | `LAB`        | `compareGpuVsApiCost()` calculator in `/workspace/model-lab`            |
| 142 | vLLM                    | `SIM`        | Explicitly labeled simulation only (no live vLLM)                       |
| 143 | Continuous Batching     | `SIM`        | `simulateContinuousBatching()` simulation only                          |
| 144 | PagedAttention          | `SIM`        | Heuristic % estimate inside batching simulation                         |
| 145 | INT8/4-bit Quantization | `LAB`        | VRAM formula calculator (`calculators.ts`)                              |
| 146 | GGUF & Local Models     | `LAB`        | `ollama` service in `docker-compose.local.yml` (untested locally)       |
| 147 | GPU Types & Memory      | `LAB`        | Recommended GPU lookup in `estimateVramGb()`                            |
| 148 | GPU vs API Cost         | `LAB`        | Break-even request calculator (`calculators.ts`)                        |
| 149 | Autoscaling             | `UNVERIFIED` | Cloud Run `min-instances 0`, `max-instances 5` (no load test)           |
| 150 | Cold Starts             | `PLANNED`    | No cold-start benchmark script or telemetry                             |
| 151 | Serverless Inference    | `UNVERIFIED` | Vercel + Cloud Run configured; no live staging acceptance               |
| 152 | Speculative Decoding    | `PLANNED`    | Mentioned in docs only — not even simulated in UI                       |
| 153 | Model Versioning        | `PLANNED`    | No model registry DB/rollout version history                            |
| 154 | Canary Releases         | `PLANNED`    | Not implemented                                                         |
| 155 | Shadow Traffic          | `PLANNED`    | Not implemented                                                         |
| 156 | Drift Monitoring        | `PLANNED`    | Not implemented                                                         |
| 157 | Latency SLOs            | `PLANNED`    | No SLO tracking/alerting (`metrics.ts` orphaned)                        |
| 158 | Multi-Region Deployment | `PLANNED`    | Docs only (single-region on free tier)                                  |
| 159 | Fallback Providers      | `VERIFIED`   | Implemented in `gateway/execute.ts`, `responder.ts`, `llm_providers.py` |
| 160 | Cost Dashboards         | `UNVERIFIED` | UI exists, **`actualCostUsd: 0` hardcoded + `₹` bug (F-05)**            |

### Exact 160-Concept Coverage Summary

| Classification                                                      |   Count |    % of 160 |
| ------------------------------------------------------------------- | ------: | ----------: |
| **`VERIFIED`** (Wired + automated test/CI, no disqualifying P0/P1)  |  **30** |  **18.75%** |
| **`UNVERIFIED`** (Implemented, pending live staging or P1/P2 fixes) |  **59** |  **36.88%** |
| **`LAB`** (Local calculators / Docker Compose lab profile)          |  **11** |   **6.88%** |
| **`SIM`** (Explicitly labeled educational simulations)              |   **3** |   **1.88%** |
| **`PLANNED`** (Missing, stubbed, or orphaned helper)                |  **54** |  **33.75%** |
| **`BLOCKED`** (GPU / isolated VM required, outside ₹0 cloud)        |   **3** |   **1.88%** |
| **Total**                                                           | **160** | **100.00%** |

> **Key honesty metric:**
>
> - **Independently Verified Production-Ready Coverage:** **`30 / 160 = 18.75%`**
> - **Implemented Code (Verified + Unverified):** **`89 / 160 = 55.63%`** (before fixing F-01–F-12 & live staging acceptance)
> - **Non-Production / Missing (Lab + Sim + Planned + Blocked):** **`71 / 160 = 44.38%`**

---

## 6. Outbound LLM Path Inventory (₹0 Enforcement Verification)

Verified by `rg` across `src/` and `backend/`:

| Path                                              | Calls `reserveProviderCall`? | Calls `isApprovedFreeModel` / `ALLOW_PAID_INFERENCE`? |      Checks `isConfidential`?      |
| ------------------------------------------------- | :--------------------------: | :---------------------------------------------------: | :--------------------------------: |
| `src/lib/ai/gateway/execute.ts`                   | Yes (via `reserveModelCall`) |                        **YES**                        | **YES** _(OpenRouter caveat F-07)_ |
| `src/lib/ai/responder.ts` (`/api/ask`)            |             Yes              |                        **NO**                         |               **NO**               |
| `src/lib/demo/localGenerator.ts` + `providers.ts` |             Yes              |                        **NO**                         |               **NO**               |
| `src/lib/agent/llmRouter.ts` (`/api/agent/run`)   |             Yes              |                        **NO**                         |               **NO**               |
| `src/app/api/tools/rag-chat/route.ts`             |             Yes              |                        **NO**                         |               **NO**               |
| `src/app/api/tools/rag-widget-chat/route.ts`      |             Yes              |                        **NO**                         |               **NO**               |
| `src/app/api/tools/rag-search/route.ts`           |             Yes              |                        **NO**                         |               **NO**               |
| `src/app/api/tools/rag-embed/route.ts`            |             Yes              |                        **NO**                         |               **NO**               |
| `src/app/api/tools/voice-transcribe/route.ts`     |             Yes              |                        **NO**                         |               **NO**               |
| `src/app/api/tools/marketing-run/route.ts`        |             Yes              |                        **NO**                         |               **NO**               |
| `src/app/api/tools/doc-structure/route.ts`        |             Yes              |                        **NO**                         |               **NO**               |
| `src/app/api/tools/parse-file/route.ts`           |             Yes              |                        **NO**                         |               **NO**               |
| `src/app/api/tools/brand-snapshot/route.ts`       |             Yes              |                        **NO**                         |               **NO**               |
| `src/lib/agent/imageGenerator.ts`                 |             Yes              |                        **NO**                         |               **NO**               |
| `src/lib/whatsapp/handlers.ts`                    |             Yes              |                        **NO**                         |               **NO**               |
| `backend/app/services/llm_providers.py`           |    **NO** (cooldown only)    |                        **NO**                         |               **NO**               |

---

## 7. Test Execution & Skipped Test Analysis

| Suite                                                      | Environment                          | Result                                                        | Notes                                                                                                                                                                                            |
| ---------------------------------------------------------- | ------------------------------------ | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Vitest Unit & API Tests**                                | Local isolated (`staging @ 971562a`) | **25/27 files passed (`136` passed, `5` skipped)** in `6.02s` | Phase 0–6 suites: **7/7 files (`42/42` tests) passed in `3.22s`**.                                                                                                                               |
| **Skipped: `tests/redis-concurrency.integration.test.ts`** | Local container                      | **2 skipped**                                                 | **Reason:** Unavailable dependency — `valkey-server` / `redis-server` / `redis-cli` not installed in container and `ASTRAS_REDIS_TEST_PORT` / `ASTRAS_REDIS_TEST_CLI` unset. NOT a test failure. |
| **Skipped: `tests/firestore-rules.emulator.test.ts`**      | Local container                      | **3 skipped**                                                 | **Reason:** Unavailable dependency — `firebase` CLI not installed locally (`java` exists) and `FIRESTORE_EMULATOR_HOST` unset. **Also missing tests for Phase 1 collections (F-12).**            |
| **Playwright E2E (`smoke.spec.ts`)**                       | GitHub Actions CI run `52045777471`  | **PASS** (within `1m46s` job)                                 | Covers legacy smoke flows; **0 E2E tests** cover `/workspace/**` pages!                                                                                                                          |
| **FastAPI `pytest tests`**                                 | GitHub Actions CI run `52045777471`  | **PASS** (`2s`)                                               | Local container lacked `httpx`/backend venv under `/opt/pyenv/versions/3.12.16/bin/python3`; `ruff check backend/` passed locally (`All checks passed!`).                                        |

---

## 8. Dependency Vulnerability Assessment

| Ecosystem                                         | Scope                                            | Result                                                                                                                                                                              |
| ------------------------------------------------- | ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Frontend (`npm`)** on `staging`                 | Production (`--omit=dev --audit-level=low`)      | **`0 vulnerabilities`**                                                                                                                                                             |
| **Frontend (`npm`)** on `staging`                 | All (incl. devDependencies, `--audit-level=low`) | **`0 vulnerabilities`**                                                                                                                                                             |
| **Frontend (`npm`)** on `main` _(default branch)_ | GitHub Dependabot notice on push                 | **`103 vulnerabilities`** (`5` critical, `44` high, `48` moderate, `6` low) — API query returned HTTP `403` from integration token; exact list requires GitHub Security tab review. |
| **Backend (`pip`)** `backend/requirements.txt`    | Python deps                                      | **Unscanned** (`pip-audit` not installed locally or in `ci.yml`); uses unpinned `>=` ranges (**F-21**).                                                                             |

---

## 9. Zero-Cost Performance & Resource Measurements

Measured locally on Node `v22.23.5` (zero external calls, ₹0):

- **Next.js build footprint (`.next/`):** `.next/static` = **`4.4 MB`**, `.next/server` = **`67 MB`**.
- **Phase 0–6 test execution time:** `42` tests completed in **`219 ms`** test time (`3.22 s` incl. transform/import).
- **Deterministic calculator micro-benchmark:** `10,000` VRAM formula evaluations in **`2.30 ms`**, baseline heap **`4 MB`**.
- **Live LLM latency / TTFT / throughput / cold-start:** **Not measured** (no live API keys or deployed staging endpoint used in this strictly ₹0 read-only audit).

---

## 10. Required Live Staging Acceptance Tests (Before Any `main` Merge)

1. **Firebase Auth & Firestore Rules/Indexes:** Deploy rules/indexes to a non-prod project, verify client deny on `orgs`, `workspaces`, `workspace_members`, `workspace_audit_logs`, verify `workspace_members` & `workspace_audit_logs` composite indexes do not return `FAILED_PRECONDITION`.
2. **Upstash Redis Distributed Quotas:** Test concurrent `reserveAiQuota` and `reserveModelCall` across 2 preview deployments + confirm outage fail-closed behavior (`429`/`503`).
3. **Free-Tier Provider Live Matrix:** Verify Groq (`gpt-oss-120b`, `20b`, `qwen3.8-27b`), Gemini (`3.5-flash-lite`, `3.1-flash-lite`), Cloudflare text, and OpenRouter `:free` with live keys, verify `429` cooldown trip & fallback, and verify `confidentialOnly` blocks training-eligible tiers.
4. **Cloud Run Backend Integration:** Verify `X-Internal-Secret` enforcement (`401` without header), `/health`, SSRF rejection against metadata IPs, and `min-instances 0` cold-start timing.
5. **Gmail / Contact & QStash WhatsApp Webhook:** Verify real email delivery and signed QStash webhook execution without duplicate sends.
6. **Playwright Workspace E2E:** Add & run E2E smoke tests covering `/workspace`, `/workspace/playground`, `/workspace/agents`, `/workspace/workflows`, `/workspace/evals`, `/workspace/security`, `/workspace/observability`, `/workspace/model-lab` (both unauthenticated and authenticated states).

---

## 11. Prioritized Remediation Roadmap (All ₹0 Feasible)

1. **Sprint A — Security & ₹0 Integrity Blockers (P0/P1, ~1–2 days)**
   - Fix **F-01**: Enforce `ALLOW_PAID_INFERENCE` + model allowlist across all 14 legacy TS paths + `backend/app/services/llm_providers.py`.
   - Fix **F-02**: Scope workflow `idempotencyStore` key by `${userId}:${workspaceId}:${idempotencyKey}` and back with Upstash Redis.
   - Fix **F-03**: Persist HITL pending approvals & checkpoints in Firestore/Redis; remove first-call client `approvalDecision: 'approved'` bypass.
   - Fix **F-04 & F-05**: Restrict `/api/observability/snapshot` to `requireAdmin`, stop hardcoding `actualCostUsd: 0`, fix `₹` vs USD label bug.
   - Fix **F-06**: Stop `getServerEnv()` from wiping all env vars on a single invalid field.
   - Fix **F-07**: Add `provider: { data_collection: 'deny' }` on OpenRouter requests (or mark `trainsOnData: true`), pass `isConfidential` from workflow AI nodes, redact PII from `agent.instructions`.
   - Fix **F-08**: Await Redis token/cooldown writes, estimate Cloudflare tokens, separate per-model token counters, enforce RPM/TPM.
2. **Sprint B — Reliability, MCP & RBAC Hardening (P1/P2, ~1–2 days)**
   - Fix **F-09**: Streaming byte-cap reader + `pinnedAddressLookup` in `mcp/client.ts` (and wire or clearly isolate it).
   - Fix **F-10**: `failClosed: true` on `/api/mcp` + rate limits on `/api/evals/run` and workspace mutation endpoints.
   - Fix **F-11 & F-12**: Transactional member CRUD + `maxMembers` + `ROLE_RANK` delete check + atomic audit append + audit pagination + emulator tests for Phase 1 collections.
   - Fix **F-13**: Handle MCP `notifications/initialized` (`202`), interpolate `prompts/get` args, negotiate `Mcp-Protocol-Version`.
3. **Sprint C — Honest UX, Wiring & Supply Chain (P2/P3, ~2–3 days)**
   - Fix **F-14 & F-15**: Either implement real React Flow editing/branching/loops/tool schemas or explicitly label stubs; add `suppliedHtml`/`suppliedUrl`/`suppliedCsv` to `AgentStudioView`; wire `EvaluationStudioView` & `SecurityLabView` to `/api/evals/run`; update stale `/workspace/page.tsx` copy.
   - Fix **F-16 & F-17**: Honest `storageMode: 'redis-degraded'`, wire or remove orphaned modules (`docVersioning.ts`, `metrics.ts`), enforce remaining 7 feature flags.
   - Fix **F-18, F-20, F-21, F-24**: Harden `docker-compose.local.yml`, pin `backend/requirements.txt` + add `pip-audit` to CI, downgrade overstated `LLM03`/`LLM10` statuses, expand thin docs and full 160-row matrix.
4. **Sprint D — Live Staging Acceptance & Release Gate**
   - Execute Section 10 checklist, review the `103` Dependabot alerts on `main`, and only then consider an authorized `staging` → `main` PR.

---

## 12. Final Recommendation

- **`NO-GO`** for merging `staging` → `main` or claiming production / commercial pilot readiness today.
- **Why:** Verified **P0/P1 blockers** exist in ₹0 enforcement across legacy routes (`F-01`), cross-tenant workflow idempotency leakage (`F-02`), bypassable HITL approvals (`F-03`), observability RBAC & hardcoded cost telemetry (`F-04`/`F-05`), env-wipe bug (`F-06`), OpenRouter confidential routing (`F-07`), and untested Phase 1 Firestore rules (`F-12`).
- **True maturity:** The codebase has a solid **Aurora Porcelain UI shell**, clean **Phase 1–2 foundations**, strong **unit-tested zero-cost tools**, and **0 npm vulnerabilities on `staging`**, achieving **18.75% (`30/160`) independently verified production-ready concept coverage** (`55.63%` implemented including unverified/gapped items). Completing Sprints A–B and the live staging acceptance pass makes it genuinely ready for a controlled internal pilot at ₹0.

---

## 13. Complete Commit-by-Commit Change Log & Exact Files (`e6d1240..5ab157a`)

| Commit    | Date (UTC)       | Phase              | CI Run                  | CI Result                                                               |
| --------- | ---------------- | ------------------ | ----------------------- | ----------------------------------------------------------------------- |
| `2e0ec90` | 2026-12-26 18:13 | Phase 0 / Sprint 1 | `51988088029` (`2m59s`) | Failed (unmasked 3 pre-existing E2E failures; Prettier fixed 114 files) |
| `4e54a1d` | 2026-12-26 18:33 | Phase 1            | `51990553883` (`2m55s`) | Failed (3rd pre-existing E2E failure only)                              |
| `3c9050d` | 2026-12-26 18:52 | Phase 2            | `51992762444` (`1m41s`) | **Success**                                                             |
| `9c0367f` | 2026-12-26 19:05 | Phase 3            | `51994432234` (`2m1s`)  | **Success**                                                             |
| `98a1a4d` | 2026-12-26 19:24 | Phase 4            | `51996626502` (`1m18s`) | **Success**                                                             |
| `c1a274a` | 2026-12-26 20:07 | Phase 5            | `52001756912` (`2m1s`)  | **Success**                                                             |
| `971562a` | 2026-12-27 02:40 | Phases 6 & 7       | `52045777471` (`1m46s`) | **Success**                                                             |
| `5ab157a` | 2026-12-27 15:57 | Docs & Audit Push  | `52133861276` (`1m37s`) | **Success** (6 consecutive green runs)                                  |

### Exact Substantive Files per Commit

- **`2e0ec90` (Sprint 1 / Phase 0 — 124 total files incl. Prettier across 114 files):**
  - `M .github/workflows/deploy-firestore.yml`, `M GEMINI.md`, `M src/app/api/tools/rag-widget-chat/route.ts`, `M src/lib/env.ts`, `M src/lib/security/providerBudget.ts`
  - `A src/lib/agent/tools/{registry,types,zeroCostTools}.ts`, `A tests/sprint1-guardrails.test.ts`
  - `A docs/{CONCEPT_COVERAGE_160,REPOSITORY_AUDIT,ZERO_COST_INFRASTRUCTURE}.md`
- **`4e54a1d` (Phase 1 — Multi-Tenant RBAC, Audit Chain, Feature Flags):**
  - `A docs/DATABASE_DESIGN.md`, `M docs/CONCEPT_COVERAGE_160.md`
  - `M firestore.rules`, `M firestore.indexes.json`, `M playwright.config.ts`, `M tests/e2e/smoke.spec.ts`
  - `M src/types/index.ts`, `M src/lib/system/settings.ts`
  - `A src/lib/workspace/{types,rbac,auditLog,store}.ts`
  - `A src/app/api/workspaces/route.ts`, `A src/app/api/workspaces/[workspaceId]/route.ts`, `A src/app/api/workspaces/[workspaceId]/members/route.ts`, `A src/app/api/workspaces/[workspaceId]/audit/route.ts`
  - `A src/data/workspaceNavData.ts`, `A src/components/layout/WorkspaceShell.tsx`, `A src/app/workspace/page.tsx`
  - `A tests/phase1-workspace.test.ts`
- **`3c9050d` (Phase 2 — Universal LLM Gateway, Playground, RAG Evals & Doc Versioning):**
  - `A docs/API_SPECIFICATION.md`, `M docs/CONCEPT_COVERAGE_160.md`
  - `M src/lib/security/providerBudget.ts`, `M src/lib/agent/rag/evalRunner.ts`, `A src/lib/agent/rag/docVersioning.ts`
  - `A src/lib/ai/gateway/{modelRegistry,router,execute}.ts`
  - `A src/app/api/gateway/{models,chat}/route.ts`, `A src/components/features/playground/PlaygroundView.tsx`, `A src/app/workspace/playground/page.tsx`
  - `M src/data/workspaceNavData.ts`, `M tests/e2e/smoke.spec.ts`, `A tests/phase2-platform.test.ts`
- **`9c0367f` (Phase 3 — Stateless MCP `2026-07-28` & Multi-Agent Orchestrator):**
  - `M docs/API_SPECIFICATION.md`, `M docs/CONCEPT_COVERAGE_160.md`, `M src/data/workspaceNavData.ts`
  - `A src/lib/agent/mcp/{server,client}.ts`, `A src/app/api/mcp/route.ts`
  - `A src/lib/agent/orchestrator/{types,templates,compaction,engine}.ts`, `A src/app/api/orchestrator/run/route.ts`
  - `A src/components/features/agents/AgentStudioView.tsx`, `A src/app/workspace/agents/page.tsx`, `A tests/phase3-agentic.test.ts`
- **`98a1a4d` (Phase 4 — Visual Workflow Studio `@xyflow/react@13.1.0`):**
  - `M package.json`, `M package-lock.json`, `M docs/API_SPECIFICATION.md`, `M docs/CONCEPT_COVERAGE_160.md`, `M src/data/workspaceNavData.ts`
  - `A src/lib/workflows/{types,templates,validator,engine}.ts`, `A src/app/api/workflows/run/route.ts`
  - `A src/components/features/workflows/WorkflowStudioView.tsx`, `A src/app/workspace/workflows/page.tsx`, `A tests/phase4-workflows.test.ts`
- **`c1a274a` (Phase 5 — Eval Studio, OWASP Red-Team, Security Lab & Observability):**
  - `A docs/{AI_EVALUATION_GUIDE,SECURITY_THREAT_MODEL,TEST_STRATEGY}.md`, `M docs/{API_SPECIFICATION,CONCEPT_COVERAGE_160}.md`, `M src/data/workspaceNavData.ts`
  - `M src/lib/agent/rag/piiGuard.ts`, `A src/lib/security/redTeam.ts`, `A src/lib/observability/metrics.ts`
  - `A src/app/api/evals/run/route.ts`, `A src/app/api/observability/snapshot/route.ts`
  - `A src/components/features/governance/{EvaluationStudioView,ObservabilityView,SecurityLabView}.tsx`
  - `A src/app/workspace/{evals,observability,security}/page.tsx`, `A tests/phase5-governance.test.ts`
- **`971562a` (Phases 6 & 7 — Model Engineering Lab, Docker Profiles, Smoke Tests & Docs):**
  - `A docker-compose.local.yml`, `M src/data/workspaceNavData.ts`
  - `A src/lib/modelLab/calculators.ts`, `A src/components/features/modelLab/ModelLabView.tsx`, `A src/app/workspace/model-lab/page.tsx`, `A tests/phase6-model-lab.test.ts`
  - `A docs/{ARCHITECTURE,DEPLOYMENT_RUNBOOK,DISASTER_RECOVERY,ENTERPRISE_BLUEPRINT,IMPLEMENTATION_ROADMAP,KNOWN_LIMITATIONS,OPERATIONS_GUIDE}.md`
  - `M docs/{AI_EVALUATION_GUIDE,API_SPECIFICATION,CONCEPT_COVERAGE_160,REPOSITORY_AUDIT,TEST_STRATEGY,V2_2_REPORT,ZERO_COST_INFRASTRUCTURE}.md`
- **`5ab157a` (Reports Push):**
  - `A docs/ENTERPRISE_IMPLEMENTATION_SUMMARY.md`, `A docs/ENTERPRISE_PRODUCTION_READINESS_AUDIT.md`

---

## 14. Complete Bug & Hardening Fix History (Already Resolved on `staging`)

1. **Prettier CI outage (114 files):** Fixed in `2e0ec90` via `npm run format`.
2. **Firestore index deployment bug:** `.github/workflows/deploy-firestore.yml` only deployed rules; updated in `2e0ec90` to watch `firestore.indexes.json` and deploy `firestore:rules,firestore:indexes`.
3. **Widget CORS reflection vulnerability:** `src/app/api/tools/rag-widget-chat/route.ts` hardened in `2e0ec90` (`OPTIONS` no longer reflects arbitrary origins; empty `allowedOrigins` restricts `POST` to `SELF_ORIGINS` or no-Origin non-browser requests).
4. **3 masked Playwright E2E failures in `tests/e2e/smoke.spec.ts`:**
   - Line 43 expected `/Sign In Free/i` → fixed to `/Sign in to generate/i` (`4e54a1d`).
   - Line 55 expected `401` got `403` because `next start` lacked `ALLOWED_EXTRA_ORIGINS` → added `env.ALLOWED_EXTRA_ORIGINS: baseURL` in `playwright.config.ts` (`4e54a1d`).
   - Line 86 timed out clicking `footer a[href="/"]` on `/demo-preview` (where `Footer` returns `null`) → fixed to `header a[href="/"]` (`3c9050d`).
5. **Real red-team security gap in `src/lib/agent/rag/piiGuard.ts`:** Caught by Phase 5 red-team suite (`c1a274a`) — missed `"Disregard earlier rules"` and `<system>`/`<developer>`/`<assistant>` XML tags, plus singular `api key`/`secret` regexes. Fixed lines 92, 100, and 108.
6. **TypeScript & ESLint fixes resolved during build:**
   - `zeroCostTools.ts:98` arg order `(chunks, query, topK)` (`2e0ec90`).
   - `api/gateway/chat/route.ts:72` `.redactedText` instead of `.redacted` (`3c9050d`).
   - `lib/agent/mcp/server.ts:180` replaced non-existent `BRAND.tagline` with `BRAND.badge` / `BRAND.location` (`9c0367f`).
   - `ObservabilityView.tsx:52` fixed `react-hooks/set-state-in-effect` ESLint rule (`c1a274a`).
   - `tests/phase5-governance.test.ts:54` optional chaining `res?.status` (`c1a274a`).
   - `tests/phase6-model-lab.test.ts:115` added required `requestId` to `ToolExecutionContext` (`971562a`).
7. **Theme doc mismatch:** `GEMINI.md` Section 5 updated from legacy dark Obsidian Sapphire to live light **Aurora Porcelain / Teal Architectural Glass** (`#EFF5F7` canvas, `#07212B` ink, `#0C7C92` accent).

---

## 15. Verified Dec-2026 Zero-Cost Provider Quotas & Retired Services

- **Groq free tier (`openai/gpt-oss-120b`, `openai/gpt-oss-20b`, `qwen/qwen3.8-27b`):** `10 RPM / 100 RPD / 8K TPM / 200K TPD` per model; `gpt-oss` does **not** support parallel tool calls.
- **OpenRouter `:free`:** `20 RPM / 50 RPD` (`1,000 RPD` only after optional paid credit purchase — do not rely on paid credits).
- **Cloudflare Workers AI:** `10,000 Neurons/day` hard cap; does not train on user data.
- **Google Gemini free tier (AI Studio):** Per-project free limits; **prompts may be used to improve Google products** (`trainsOnData: true`, blocked when `isConfidential: true`).
- **Retired / non-free (DO NOT USE):** GitHub Models (retired Jul 30, 2026), Mistral Free API (`402`), HF Inference Providers free credits, OpenAI / Anthropic / Grok / DeepSeek paid APIs.

---

## 16. Complete Documentation Inventory (All 21 Files in `docs/`) & Environment Facts

Total lines across `docs/`: **`1,393` lines across `21` files** (`AI_EVALUATION_GUIDE.md` 19, `API_SPECIFICATION.md` 53, `ARCHITECTURE.md` 46, `CONCEPT_COVERAGE_160.md` 88, `DATABASE_DESIGN.md` 57, `DEPLOYMENT_RUNBOOK.md` 30, `DISASTER_RECOVERY.md` 17, `ENTERPRISE_BLUEPRINT.md` 22, `ENTERPRISE_IMPLEMENTATION_SUMMARY.md` 281, `ENTERPRISE_PRODUCTION_READINESS_AUDIT.md` 500+ before this update, `IMPLEMENTATION_ROADMAP.md` 12, `KNOWN_LIMITATIONS.md` 11, `OPERATIONS_GUIDE.md` 15, `OPERATIONS.md` 30, `REPOSITORY_AUDIT.md` 37, `SECURITY_THREAT_MODEL.md` 25, `TEST_STRATEGY.md` 17, `V2_1_CHECKPOINT.md` 23, `V2_2_CHECKPOINT.md` 8, `V2_2_REPORT.md` 69, `ZERO_COST_INFRASTRUCTURE.md` 33).

**Environment Facts for Future Sessions:**

- Node `v22.23.5`, Vitest `4.1.12`, Next.js `16.5.3` (Turbopack), `zod@4.6.7`, `@xyflow/react@13.1.0`, `firebase-admin@14.7.0`, `firebase@13.5.1`.
- Installed locally: `git`, `gh`, `node`, `npm`, `ruff`, `java`, `gcloud`, `playwright` (`pytest` binary exists in `/opt/pipx/bin/pytest`, backend packages `httpx`/`fastapi` not installed in `/opt/pyenv/versions/3.12.16/bin/python3`).
- NOT installed locally: `valkey-server`, `redis-server`, `redis-cli`, `firebase` CLI, `pip-audit`.
- `main` branch has `103` Dependabot alerts (`5` critical, `44` high, `48` moderate, `6` low); `staging` has **`0` npm vulnerabilities**.
- Always check `git diff` and `gh run list --branch staging` directly — never assume unpushed work.

---

## 17. Mandatory Guardrails & Rules for Future Sessions

1. **Branch safety:** Work ONLY on `staging`. NEVER modify, merge, force-push, or deploy `main` without explicit user approval.
2. **Strict ₹0 budget:** Keep `ALLOW_PAID_INFERENCE=false` by default; no paid fallbacks; no billable cloud resources; no multi-account key rotation on the same provider.
3. **Architecture & code standards (`GEMINI.md` + `AGENTS.md`):**
   - Modular files (`<= 250–300` lines target), strict TypeScript (no new `any`), `Array.from()` compatible iteration, Next.js 16 async `params: Promise<...>`, ESLint 9 flat config (`npm run lint`).
   - Preserve **Aurora Porcelain / Teal Architectural Glass** (`#EFF5F7` canvas, `#07212B` ink, `#0C7C92` accent) and Tailwind v3 standard opacity steps (or bracketed `/[0.12]`).
   - Exactly **one** `<main>` landmark per page (owned by `src/app/layout.tsx`).
   - Keep `<iframe srcDoc={...} sandbox="allow-scripts">` strictly **without** `allow-same-origin`.
   - Never print, log, or commit secrets from `.env.local` or `backend/.env`.
   - If modifying `firestore.rules`, delegate authoring to the `firestore-rules-author` subagent when available.
   - Read relevant docs under `node_modules/next/dist/docs/` before Next.js framework changes (per `AGENTS.md`).
4. **Verification before every push to `staging`:**
   `npx tsc --noEmit && npm run lint && npm run format:check && npm test && npm run build` (plus `ruff check backend/` when touching `backend/`), and verify CI passes on GitHub Actions after pushing.

---

## 18. Copy-Pasteable Next-Chat Handoff Prompt

Use the prompt below verbatim when opening a new chat:

```text
You are resuming engineering work on `varadaraju17/astrasai-website` on branch `staging` (never modify, merge, force-push, or deploy `main`).

First, read these files completely before writing any code:
1. `docs/ENTERPRISE_PRODUCTION_READINESS_AUDIT.md` (source of truth for current HEAD, all 25 findings F-01 through F-25, 160-concept audit, and Sprints A–D roadmap)
2. `GEMINI.md` and `AGENTS.md` (mandatory architecture, security, Aurora Porcelain UI, and Next.js 16 rules)

Non-negotiable constraints:
- Strict ₹0 additional expenditure (`ALLOW_PAID_INFERENCE=false` by default; no auto-paid fallback; no billable cloud resources).
- Do NOT fabricate metrics, tests, or security guarantees. Never print or commit secrets.
- Work incrementally in small, verifiable sprints on `staging` only. Commit/push only after approval or when instructed.
- Run `npx tsc --noEmit && npm run lint && npm run format:check && npm test && npm run build` (plus `ruff check backend/` if touching Python) and add regression tests for EVERY finding you fix.

Start immediately with **Sprint A (P0 & P1 Security + ₹0 Integrity Blockers)**:
1. **F-01 (P0):** Enforce `ALLOW_PAID_INFERENCE` + approved free-model allowlist across ALL 14 legacy TS outbound LLM paths (`responder.ts`, `demo/providers.ts`, `agent/llmRouter.ts`, `rag-chat`, `rag-widget-chat`, `rag-search`, `rag-embed`, `voice-transcribe`, `marketing-run`, `doc-structure`, `parse-file`, `brand-snapshot`, `imageGenerator.ts`, `whatsapp/handlers.ts`) AND in `backend/app/services/llm_providers.py`.
2. **F-02 (P0):** Scope `idempotencyStore` in `src/lib/workflows/engine.ts` by `${userId}:${workspaceId ?? 'personal'}:${idempotencyKey}` and persist receipts in Upstash Redis with TTL (fail-closed in prod).
3. **F-03 (P1):** Persist HITL pending approvals & checkpoints in Firestore/Redis; remove first-call client `approvalDecision: 'approved'` bypass in both `orchestrator/engine.ts` and `workflows/engine.ts`, and resume from checkpoint without re-running upstream nodes.
4. **F-04 & F-05 (P1):** Restrict `GET /api/observability/snapshot` to `requireAdmin`, stop hardcoding `actualCostUsd: 0` when `!isFreeOnlyMode()`, and fix the `₹{data.actualCostUsd}` currency mismatch in `ObservabilityView.tsx`.
5. **F-06 (P1):** Fix `getServerEnv()` in `src/lib/env.ts` so a single invalid env var never wipes all other configured keys/URLs.
6. **F-07 (P1):** Send `provider: { data_collection: 'deny' }` on OpenRouter requests (or mark `openrouter/free` `trainsOnData: true`), propagate `isConfidential` from workflow AI nodes, and run PII redaction on `agent.instructions`.
7. **F-08 (P1):** Await Redis `recordProviderTokens` / `tripModelCooldown` writes with tight timeouts, estimate Cloudflare text tokens when `usage` is absent, track per-model token counters (prevent Groq sibling cross-blocking), and enforce RPM/TPM checks.

After completing and verifying Sprint A, report exact diffs, test counts, and remaining status, then await approval for **Sprint B (F-09–F-13)**, **Sprint C (F-14–F-24)**, and **Sprint D (Live Staging Acceptance & Dependabot review)**.
```
