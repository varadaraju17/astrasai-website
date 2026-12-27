# Astras AI Enterprise OS — Detailed Implementation Report

**Repository:** `varadaraju17/astrasai-website`  
**Target branch:** `staging` (HEAD `971562a`, base `e6d1240`)  
**Production branch:** `main` (untouched — no merge, force-push, or deploy performed)  
**Additional budget policy:** Strictly ₹0 (`ALLOW_PAID_INFERENCE=false` by default; no automatic paid fallback)  
**Latest CI verification:** Run `52045777471` — **SUCCESS (`1m46s`)** on `origin/staging` (5 consecutive green CI runs)

---

## 1. Executive Summary

Across **7 commits** on `staging` (`2e0ec90` → `971562a`), Astras AI was stabilized and extended from its existing Next.js 16 + FastAPI marketing/studio foundation into **Astras AI Enterprise OS**, while preserving all existing services, studios, branding, and the **Aurora Porcelain** design system.

Key outcomes:

- Restored CI health on `staging` (fixed 114 Prettier formatting errors and 3 masked Playwright E2E failures), achieving **5 consecutive green CI runs** (`3c9050d`, `9c0367f`, `98a1a4d`, `c1a274a`, `971562a`).
- Enforced strict **₹0 free-only AI guardrails** across environment defaults, per-model daily caps, confidential-data routing gates, and automated tests.
- Added multi-tenant **Enterprise Workspace RBAC** with SHA-256 hash-chained audit logs, **Universal LLM Gateway**, **AI Playground**, **stateless MCP server/client (`2026-07-28`)**, **bounded multi-agent orchestrator**, **Visual Workflow Studio (`@xyflow/react`)**, **Eval Studio**, **OWASP LLM Top 10 Security Lab**, **Observability/FinOps dashboard**, and **AI Model Engineering Lab**.
- Completed all **15 required engineering documentation deliverables** in `docs/` alongside the existing `OPERATIONS.md` and `V2_*` reports.
- Local verification suite at HEAD `971562a`: `tsc --noEmit` (0 errors), `eslint .` (0 errors), `prettier --check` (clean), `vitest run` (**25/27 test files passed; 136 passed, 5 skipped**), `next build` (**103/103 static pages generated**).

---

## 2. Commit & CI History on `staging`

| Commit    | Phase              | Summary                                                                                                                                               | CI Run                                   | Status                             |
| --------- | ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- | ---------------------------------- |
| `2e0ec90` | Phase 0 / Sprint 1 | Restored CI formatting, locked free-only budgets, hardened widget CORS, fixed Firestore index deploy workflow, added Zod tool registry & Phase 0 docs | — (unmasked 3 pre-existing E2E failures) | Formatting fixed                   |
| `4e54a1d` | Phase 1            | Multi-tenant workspace RBAC, SHA-256 hash-chained audit logs, feature flags, `WorkspaceShell` UI, Firestore rules/indexes & fixed 2 of 3 E2E tests    | `51990553883` (`2m55s`)                  | Failed (3rd pre-existing E2E test) |
| `3c9050d` | Phase 2            | Universal LLM Gateway, Cloudflare text entries, AI Playground, MRR/nDCG/Context Precision evals, doc versioning & fixed final E2E test                | `51992762444` (`1m41s`)                  | **Success**                        |
| `9c0367f` | Phase 3            | Stateless MCP server/client (`2026-07-28`), bounded multi-agent orchestrator, 10 enterprise templates, HITL approval gate & Agent Studio UI           | `51994432234` (`2m1s`)                   | **Success**                        |
| `98a1a4d` | Phase 4            | Visual Workflow Studio (`@xyflow/react`), 16 node types, Kahn DAG validator, retries/backoff, idempotency & HITL checkpoints                          | `51996626502` (`1m18s`)                  | **Success**                        |
| `c1a274a` | Phase 5            | Eval Studio, OWASP red-team suite, `piiGuard.ts` hardening, Security Lab, Observability/FinOps dashboard & governance docs                            | `52001756912` (`2m1s`)                   | **Success**                        |
| `971562a` | Phases 6 & 7       | Model Engineering Lab calculators/UI, `docker-compose.local.yml` profiles, Phase 6/7 zero-cost smoke tests & remaining enterprise docs                | `52045777471` (`1m46s`)                  | **Success**                        |

---

## 3. High-Level Architecture

```mermaid
flowchart TB
  subgraph UI["Frontend — Next.js 16 / React / Aurora Porcelain"]
    Existing["Existing Marketing & Tool Studios"]
    WS["/workspace — WorkspaceShell"]
    PG["/workspace/playground"]
    AG["/workspace/agents"]
    WF["/workspace/workflows"]
    EV["/workspace/evals"]
    SEC["/workspace/security"]
    OBS["/workspace/observability"]
    LAB["/workspace/model-lab"]
  end

  subgraph API["Next.js App Router APIs"]
    WAPI["/api/workspaces/**"]
    GAPI["/api/gateway/{models,chat}"]
    MAPI["/api/mcp"]
    OAPI["/api/orchestrator/run"]
    WFAPI["/api/workflows/run"]
    EAPI["/api/evals/run"]
    OBSAPI["/api/observability/snapshot"]
  end

  subgraph Core["Shared Server Libraries (src/lib/)"]
    RBAC["workspace/{rbac,auditLog,store}"]
    GW["ai/gateway/{modelRegistry,router,execute}"]
    BUD["security/providerBudget (ALLOW_PAID_INFERENCE=false)"]
    REG["agent/tools/{registry,zeroCostTools}"]
    MCP["agent/mcp/{server,client}"]
    ORCH["agent/orchestrator/{engine,templates,compaction}"]
    WFE["workflows/{validator,engine,templates}"]
    GOV["security/redTeam + agent/rag/piiGuard + observability/metrics"]
  end

  subgraph Infra["Zero-Cost Data & Free-Tier Inference"]
    FB["Firebase Auth + Firestore (rules & indexes)"]
    REDIS["Upstash Redis / Local Valkey (optional)"]
    FREE["Free-Tier Providers: Groq / Gemini / Cloudflare / OpenRouter :free"]
  end

  WS --> WAPI --> RBAC --> FB
  PG --> GAPI --> GW --> BUD --> FREE
  AG --> OAPI --> ORCH --> REG
  ORCH --> MCP
  MAPI --> MCP --> REG
  WF --> WFAPI --> WFE --> REG
  EV --> EAPI --> GOV
  SEC --> GOV
  OBS --> OBSAPI --> BUD
  GW -.-> REDIS
```

---

## 4. Phase-by-Phase Detailed Changes

### Phase 0 / Sprint 1 — Audit, Stabilization & Free-Only Guardrails (`2e0ec90`)

- **CI formatting fix:** Ran Prettier across 114 unformatted files blocking `npm run format:check` in GitHub Actions (`124` total files changed in `2e0ec90`, `3,128` insertions / `1,306` deletions including formatting).
- **Design system alignment:** Updated `GEMINI.md` Section 5 to match the live **Aurora Porcelain / Teal Architectural Glass** theme (`#EFF5F7` canvas, `#07212B` ink, `#0C7C92` accent) instead of legacy dark theme tokens.
- **Firestore deployment bug fix:** Updated `.github/workflows/deploy-firestore.yml` to deploy both `firestore:rules,firestore:indexes` and watch `firestore.indexes.json`.
- **Widget CORS hardening:** Updated `src/app/api/tools/rag-widget-chat/route.ts` so `OPTIONS` no longer reflects arbitrary origins and empty `allowedOrigins` restricts `POST` to `SELF_ORIGINS` (or non-browser requests without `Origin`).
- **Strict ₹0 budget & privacy locks:** Updated `src/lib/env.ts` and `src/lib/security/providerBudget.ts`:
  - `ALLOW_PAID_INFERENCE` defaults to `'false'`.
  - Reconciled provider daily limits (`gemini: 500`, `groq: 300`, `openrouter: 50`, `cloudflare: 100`).
  - Added `MODEL_FREE_TIER_LIMITS`, `isFreeOnlyMode()`, `isApprovedFreeModel()` (with `paid_blocked` and `confidential_blocked` gates), and `reserveModelCall()`.
- **Unified Zod Tool Registry (zero LLM tokens):**
  - `src/lib/agent/tools/types.ts`
  - `src/lib/agent/tools/zeroCostTools.ts` (`audit_seo_html`, `extract_claim_evidence`, `audit_invoice_csv`, `search_supplied_text`)
  - `src/lib/agent/tools/registry.ts` (allowlist, auth, approval, and Zod validation enforcement)
- **Tests & Docs:** Added `tests/sprint1-guardrails.test.ts` (9 tests), `docs/REPOSITORY_AUDIT.md`, `docs/ZERO_COST_INFRASTRUCTURE.md`, and `docs/CONCEPT_COVERAGE_160.md`.

---

### Phase 1 — Enterprise Foundation, RBAC & Audit Logs (`4e54a1d`)

- **Feature flags:** Extended `src/types/index.ts` and `src/lib/system/settings.ts` with `EnterpriseFeatureFlagId`, `DEFAULT_FEATURE_FLAGS` (all disabled by default), `featureFlagsPatchSchema`, and `isFeatureEnabled()`.
- **Multi-tenant workspace core:**
  - `src/lib/workspace/types.ts`
  - `src/lib/workspace/rbac.ts` (4-role RBAC: `owner`, `admin`, `editor`, `viewer`, `canAssignWorkspaceRole`, `assertWorkspaceTenantMatch`)
  - `src/lib/workspace/auditLog.ts` (transactional SHA-256 hash-chained `workspace_audit_logs` + `verifyAuditChain`)
  - `src/lib/workspace/store.ts`
- **API routes:**
  - `src/app/api/workspaces/route.ts`
  - `src/app/api/workspaces/[workspaceId]/route.ts`
  - `src/app/api/workspaces/[workspaceId]/members/route.ts`
  - `src/app/api/workspaces/[workspaceId]/audit/route.ts`
- **Database security & indexes:**
  - Updated `firestore.rules` (authored via the `firestore-rules-author` specialist subagent) with deny-by-default rules for `orgs`, `workspaces`, `workspace_members`, and `workspace_audit_logs`.
  - Updated `firestore.indexes.json` with composite indexes for `workspace_members` and `workspace_audit_logs`.
- **Workspace UI:**
  - `src/data/workspaceNavData.ts`
  - `src/components/layout/WorkspaceShell.tsx`
  - `src/app/workspace/page.tsx`
- **E2E fixes (2 of 3 pre-existing failures):**
  - Updated `playwright.config.ts` to pass `ALLOWED_EXTRA_ORIGINS: baseURL` to `next start`.
  - Updated `tests/e2e/smoke.spec.ts` expectation from `/Sign In Free/i` to `/Sign in to generate/i`.
- **Tests & Docs:** Added `tests/phase1-workspace.test.ts` (6 tests), `docs/DATABASE_DESIGN.md`, updated `docs/CONCEPT_COVERAGE_160.md`.

---

### Phase 2 — Universal LLM Gateway, Playground & RAG Upgrades (`3c9050d`)

- **Gateway & routing:**
  - Extended `MODEL_FREE_TIER_LIMITS` in `src/lib/security/providerBudget.ts` with Cloudflare Workers AI text models.
  - Added `src/lib/ai/gateway/modelRegistry.ts`, `src/lib/ai/gateway/router.ts`, and `src/lib/ai/gateway/execute.ts` covering Groq, Gemini, Cloudflare Workers AI text, and OpenRouter `:free` with cooldown/privacy/tier routing, `shadowCostUsd`, and `actualCostUsd: 0`.
- **API routes & UI:**
  - `src/app/api/gateway/models/route.ts`
  - `src/app/api/gateway/chat/route.ts`
  - `src/components/features/playground/PlaygroundView.tsx`
  - `src/app/workspace/playground/page.tsx`
- **RAG evaluation & document versioning:**
  - Extended `src/lib/agent/rag/evalRunner.ts` with **MRR**, **nDCG@k**, and **Context Precision** (`avgContextPrecision`) alongside Hit Rate@k and Recall.
  - Added `src/lib/agent/rag/docVersioning.ts` (SHA-256 deduplication and version lineage).
- **Final E2E fix (3 of 3):** Updated `tests/e2e/smoke.spec.ts` line 87 from `footer a[href="/"]` to `header a[href="/"]` on `/demo-preview` (where `Footer` intentionally returns `null`).
- **Tests & Docs:** Added `tests/phase2-platform.test.ts` (5 tests), `docs/API_SPECIFICATION.md`, updated `src/data/workspaceNavData.ts` and `docs/CONCEPT_COVERAGE_160.md`.

---

### Phase 3 — Stateless MCP (`2026-07-28`) & Multi-Agent Orchestrator (`9c0367f`)

- **Zero-bloat MCP implementation (no new npm dependencies):**
  - `src/lib/agent/mcp/server.ts` — stateless JSON-RPC 2.0 MCP server reusing existing `zod@4` `z.toJSONSchema()` over registered tools.
  - `src/lib/agent/mcp/client.ts` — remote MCP client enforcing HTTPS, explicit allowlist, `assertPublicHost` SSRF protection, and `untrustedExternalData: true` tagging.
  - `src/app/api/mcp/route.ts`
- **Bounded multi-agent orchestrator:**
  - `src/lib/agent/orchestrator/types.ts`
  - `src/lib/agent/orchestrator/templates.ts` (10 enterprise agent templates)
  - `src/lib/agent/orchestrator/compaction.ts` (deterministic context compaction)
  - `src/lib/agent/orchestrator/engine.ts` (0-token workers first, `maxSteps`, `tokenBudget`, HITL `awaiting_approval` pause/resume, checkpoints, verifier)
- **API & UI:**
  - `src/app/api/orchestrator/run/route.ts`
  - `src/components/features/agents/AgentStudioView.tsx`
  - `src/app/workspace/agents/page.tsx`
- **Tests & Docs:** Added `tests/phase3-agentic.test.ts` (7 tests), updated `docs/API_SPECIFICATION.md`, `src/data/workspaceNavData.ts`, and `docs/CONCEPT_COVERAGE_160.md`.

---

### Phase 4 — Visual Workflow Studio & Execution Engine (`98a1a4d`)

- **Dependency added:** `@xyflow/react` (`package.json` / `package-lock.json`; `0` critical prod vulnerabilities reported by `npm audit`).
- **Workflow engine:**
  - `src/lib/workflows/types.ts` (16 node types)
  - `src/lib/workflows/templates.ts` (3 workflow templates)
  - `src/lib/workflows/validator.ts` (Kahn topological DAG validator with cycle, loop-bound, and HTTPS checks)
  - `src/lib/workflows/engine.ts` (retries with exponential backoff, idempotency receipts, `error_handler` recovery, HITL approval pause/resume, `dryRunNoLlm`)
- **API & UI:**
  - `src/app/api/workflows/run/route.ts`
  - `src/components/features/workflows/WorkflowStudioView.tsx`
  - `src/app/workspace/workflows/page.tsx`
- **Tests & Docs:** Added `tests/phase4-workflows.test.ts` (5 tests), updated `docs/API_SPECIFICATION.md`, `src/data/workspaceNavData.ts`, and `docs/CONCEPT_COVERAGE_160.md`.

---

### Phase 5 — Eval Studio, Security Lab & Observability/FinOps (`c1a274a`)

- **OWASP LLM Top 10 & red-team regression suite:**
  - `src/lib/security/redTeam.ts` (`OWASP_LLM_CONTROLS` LLM01–LLM10 + 7-probe 0-token `runRedTeamSuite()`).
  - **Real security bug caught & fixed:** Hardened `src/lib/agent/rag/piiGuard.ts` after the red-team suite revealed missed prompt-injection phrasing (`"Disregard earlier rules"`) and missed `<system>` / `<developer>` / `<assistant>` XML control tokens. Also pluralized `api keys?` / `secrets?` patterns.
- **Observability metrics:**
  - `src/lib/observability/metrics.ts` (`computeLatencyPercentiles`, `computeTtftMs` — zero hardcoded telemetry; returns zeroes when no samples exist).
- **APIs & UI:**
  - `src/app/api/evals/run/route.ts`
  - `src/app/api/observability/snapshot/route.ts` (enforces server-side auth — rejects unauthenticated requests with `401`)
  - `src/components/features/governance/EvaluationStudioView.tsx` + `src/app/workspace/evals/page.tsx`
  - `src/components/features/governance/SecurityLabView.tsx` + `src/app/workspace/security/page.tsx`
  - `src/components/features/governance/ObservabilityView.tsx` + `src/app/workspace/observability/page.tsx`
- **Tests & Docs:** Added `tests/phase5-governance.test.ts` (5 tests), `docs/SECURITY_THREAT_MODEL.md`, `docs/AI_EVALUATION_GUIDE.md`, `docs/TEST_STRATEGY.md`, updated `docs/API_SPECIFICATION.md`, `src/data/workspaceNavData.ts`, and `docs/CONCEPT_COVERAGE_160.md`.

---

### Phases 6 & 7 — Model Engineering Lab, Local Profiles, Smoke Tests & Final Docs (`971562a`)

- **Model Engineering Lab:**
  - `src/lib/modelLab/calculators.ts`:
    - `tokenizePreview()` — deterministic approximate subword preview (`approximate: true`)
    - `estimateVramGb()` — `FP16` / `INT8` / `INT4` weights + KV cache + overhead + GPU recommendation
    - `compareGpuVsApiCost()` — monthly API vs dedicated GPU cost & break-even requests
    - `simulateContinuousBatching()` — clearly labeled educational simulation (`simulation: true`)
  - `src/components/features/modelLab/ModelLabView.tsx`
  - `src/app/workspace/model-lab/page.tsx` (wired as `beta` in `src/data/workspaceNavData.ts`)
- **Local infrastructure profiles:**
  - `docker-compose.local.yml` — FastAPI backend plus optional `lab` profile (`valkey`, `pgvector`, `ollama`) and `observability` profile (`prometheus`, `grafana`).
- **Phase 6 & 7 tests:**
  - `tests/phase6-model-lab.test.ts` (5 tests) — unit tests for all 4 calculators plus an end-to-end Phase 7 zero-cost smoke test combining `audit_seo_html`, `extract_claim_evidence`, `runGoldenEvaluation`, and `runRedTeamSuite` verifying **`tokensUsed === 0`**.
- **Completed all remaining Section 11 docs (plus Prettier formatting on existing docs):**
  - Added: `ARCHITECTURE.md`, `DEPLOYMENT_RUNBOOK.md`, `DISASTER_RECOVERY.md`, `ENTERPRISE_BLUEPRINT.md`, `IMPLEMENTATION_ROADMAP.md`, `KNOWN_LIMITATIONS.md`, `OPERATIONS_GUIDE.md`.
  - Updated/formatted: `AI_EVALUATION_GUIDE.md`, `API_SPECIFICATION.md`, `CONCEPT_COVERAGE_160.md`, `REPOSITORY_AUDIT.md`, `TEST_STRATEGY.md`, `V2_2_REPORT.md`, `ZERO_COST_INFRASTRUCTURE.md`.

---

## 5. Complete Documentation Inventory (`docs/`)

All 15 required engineering documents exist alongside the pre-existing `OPERATIONS.md`, `V2_1_CHECKPOINT.md`, `V2_2_CHECKPOINT.md`, and `V2_2_REPORT.md`:

1. `ENTERPRISE_BLUEPRINT.md`
2. `REPOSITORY_AUDIT.md`
3. `CONCEPT_COVERAGE_160.md`
4. `ARCHITECTURE.md`
5. `DATABASE_DESIGN.md`
6. `API_SPECIFICATION.md`
7. `SECURITY_THREAT_MODEL.md`
8. `ZERO_COST_INFRASTRUCTURE.md`
9. `IMPLEMENTATION_ROADMAP.md`
10. `TEST_STRATEGY.md`
11. `AI_EVALUATION_GUIDE.md`
12. `DEPLOYMENT_RUNBOOK.md`
13. `DISASTER_RECOVERY.md`
14. `OPERATIONS_GUIDE.md`
15. `KNOWN_LIMITATIONS.md`

---

## 6. Verification Results at HEAD `971562a`

| Check                                            | Result                                                                                         |
| ------------------------------------------------ | ---------------------------------------------------------------------------------------------- |
| `npx tsc --noEmit`                               | **0 errors**                                                                                   |
| `npm run lint` (`eslint .`)                      | **0 errors**                                                                                   |
| `npm run format:check`                           | **All matched files use Prettier code style**                                                  |
| `npm test` (`vitest run`)                        | **25/27 test files passed** (`136` passed, `2` integration/emulator files / `5` tests skipped) |
| `npm run build` (`next build` Turbopack)         | **103/103 static pages generated**                                                             |
| GitHub Actions CI (`staging`, run `52045777471`) | **Success (`1m46s`)**                                                                          |

---

## 7. Known Limitations & Pre-Production Notes

Directly grounded in `docs/KNOWN_LIMITATIONS.md` and GitHub push notices:

1. **Free-tier quotas & SLAs:** External free tiers (Groq `100 RPD/model`, OpenRouter `:free` `50 RPD`, Cloudflare `10K Neurons/day`, Gemini per-project limits) support a **controlled internal/staging pilot**, not high-volume commercial SLAs.
2. **Confidential data routing:** Gemini free tier may use prompts to improve products; pass `confidentialOnly: true` to block training-eligible tiers, or use local Ollama / `llama.cpp`.
3. **In-memory workflow idempotency:** Workflow idempotency receipts in `src/lib/workflows/engine.ts` use bounded per-instance memory — extend to Redis before multi-instance concurrent scaling.
4. **Outbound `http_request` workflow node:** Intentionally blocked by default until a per-workspace origin allowlist is configured.
5. **Simulated / approximate lab features:** Tokenizer preview in `/workspace/model-lab` is approximate, and vLLM batching / PagedAttention views are **educational simulations**, not live GPU telemetry.
6. **Hardware-dependent items:** Computer Use (#80), real LoRA/distillation/quantization training runs, and live vLLM GPU serving require local/dedicated GPUs outside the ₹0 serverless cloud stack.
7. **Live staging acceptance pending:** Deployed Firebase Auth/rules/indexes, live Upstash Redis/QStash, Cloud Run TLS/delegation, and Gmail delivery still require an authorized live staging acceptance pass before merging `staging` → `main`.
8. **Dark mode:** Light **Aurora Porcelain** is canonical today (`dark_mode` flag reserved for future tokens).
9. **Default branch (`main`) Dependabot alerts:** GitHub reports `103` vulnerabilities on the older default branch `main` (`5` critical, `44` high, `48` moderate, `6` low). `staging` has remained clean against `npm audit --omit=dev --audit-level=critical`.
10. **Local Python env:** `pytest` could not collect locally due to missing container packages (`httpx`/`fastapi`); backend checks run in GitHub Actions CI.
