# Astras AI V4.2 — Release Gate Report

**Branch:** `staging` (Production `main` strictly untouched)
**Base Code Commit (already on `origin/staging`):** `b4392fd`
**Rollback Checkpoint:** `v3.0-beta-2debe41`
**Spend:** Strictly **₹0** (`ALLOW_PAID_INFERENCE=false`)
**Deployment Policy:** **Local commits only** until the user explicitly requests `push` (to conserve Vercel preview deployment storage).
**Verdict:** **CONDITIONAL GO for `staging` V4.2 Beta** · **NO-GO for `main` Production Merge** until the live authenticated checks in Section 4 pass.

---

## 1. V4.2 Commits on `staging`

| Commit | Scope |
|---|---|
| `fb6a6d3` | **P0 — Checkpoint Batches 1–13:** 81 files (`+4,080/-990`), nav grouping (`Advanced tools`), chat race safety, RAG sync transactions, workflow approval recovery, model budgets, FastAPI upload/export guards, offline PWA cache hygiene, and E2E specs. |
| `bea2b25` | **P1 Slice 1 — Shared UI Primitives & Chat Redesign:** `WorkspaceSurface.tsx` (`WorkspacePageHeader`, `WorkspaceTabs`, `WorkspaceEmptyState`, `WorkspaceDrawer`), extracted `ChatMessageList`, `ChatComposer`, and on-demand `ChatMemoryDrawer` from `UnifiedChatView.tsx` (`-165` net lines, calm `max-w-3xl` reading column). |
| `55e838e` | **P1 Slice 2 — Shell & Knowledge Rhythm:** Dark/focus-ring polish in `WorkspaceShell.tsx` (`232px` rail) + adopted shared `WorkspaceTabs` in `RagSandboxView.tsx`. |
| `b4392fd` | **P2 — Workflow Run Linkage & Policy Audit:** Verified model-level accounting in `responder.ts` and `backend/app/services/llm_providers.py`; added `POST /api/workflows/runs` with `editor+` RBAC, cross-tenant `404`, `planParallelWorkflowBatches` DAG check, audit logging, and `tests/v4.2-p2-workflow-runs.test.ts` (`3/3`). |
| `88d8156` | **Studio Polish (pushed):** Standardized Aurora Porcelain + dark/focus rhythm in `DocStudioView`, `WorkflowStudioView`, and `AgentWorkspace` (`+31/-63`). |
| `4752c4a` | *(local)* Recorded live staging guest guards (`10/10`) and 4-call capped free-tier LLM benchmark (`401` tokens, `₹0`). |
| `f93495e` | *(local)* Added commented `STAGING_*` placeholders to `.env.example`. |
| `18a4570` | *(local)* Recorded `38/38` authenticated staging smoke (`0` issues, `5/5` API checks) and Firestore index deployment status. |
| *pending* | **V4.2 / V4.3 / V4.4 Core Modules:** Added unified `src/lib/ai/capabilityRegistry.ts` (`CAPABILITY_REGISTRY` over studios/agents/workflows/tools), flagged zero-cost `src/lib/agent/rag/graphRag.ts` & `src/lib/agent/rag/queryExpansion.ts` (entity co-occurrence 1–2 hop expansion + HyDE/multi-query offline harness), zero-dependency W3C `traceparent` + OTLP-shaped `src/lib/observability/tracing.ts`, and `10` new deterministic unit tests. |

---

## 2. Observed Verification Results (Local)

- **`node scripts/check-concepts.mjs`:** PASS (`160/160` unique IDs; `90` VERIFIED / `24` UNVERIFIED / `11` LAB / `3` SIM / `29` PLANNED / `3` BLOCKED)
- **`npx tsc --noEmit` / `npm run lint` / `npm run build`:** PASS (`0` errors, `114/114` routes) *(verified at `b4392fd`)*
- **`npm test` (`vitest run`):** **55 passed | 2 env-gated skipped (57 files)**, **301 passed | 11 skipped (312 tests)**
  - Skipped locally (not counted as passing): `tests/firestore-rules.emulator.test.ts` (`9` tests) and `tests/redis-concurrency.integration.test.ts` (`2` tests). Both ran and passed previously during Batch 2/10 local container checks.
- **Offline Quality Benchmarks (`0` LLM calls):**
  - `tests/v4-acceptance-gates.test.ts`: **20-case RAG** `100%` Hit@5, `MRR 0.975`, `nDCG 0.9815` (`43.85 ms`); **14-case Brain** `14/14` (`100%`).
  - `tests/v4.2-offline-quality.test.ts`: `6/6` hits @ 3, `MRR 1.0`, `nDCG@3 1.0`, `contextPrecision 0.7778`, `3/3` abstention cases.
- **FastAPI Backend:** `ruff check backend/` **All checks passed** · `pytest backend/tests/` **43 passed**.
- **Playwright (local production build):**
  - `/workspace/chat` (`1280×800` & `390×844`): HTTP `200`, `1` `<main>`, `0` overflow, `Memory` drawer opens & closes on `Escape`, `0` errors.
  - `/tools/rag-sandbox` (`1280×800` & `390×844`): HTTP `200`, `1` `<main>`, `0` overflow, `role="tablist"` present, `0` errors.

---

## 3. Vercel Storage & Push Discipline

- Do **not** push intermediate slices automatically. Batch local commits and push only on explicit user request (`push`) to avoid unnecessary Vercel preview builds.
- In Vercel **Project Settings → General / Deployment Retention**, enable a short retention window for Preview deployments and delete obsolete staging previews to reclaim storage.

---

## 4. Live Gate Results (2026-12-29)

### A. Live Staging HTTP & Guest Auth Guards (`10/10` PASS)
- `GET /api/health`, `/workspace/chat`, `/tools/rag-sandbox`, `/workspace/workflows` → **HTTP `200`**
- `GET /api/projects`, `GET /api/workflows/runs`, `POST /api/workflows/runs`, `GET /api/observability/snapshot`, `GET /api/agents`, `POST /api/brain` → **HTTP `401`**

### B. Capped 4-Call Live Free-Tier LLM Benchmark (`401` total tokens, `₹0` spend)
| Provider / Model | Status | Latency | Tokens | Observation |
|---|---:|---:|---:|---|
| Cloudflare `@cf/meta/llama-3.1-8b-instruct` | `200` | `424 ms` | `76` | Complete, accurate one-sentence answer |
| Gemini `gemini-3.1-flash-lite` | `200` | `1,740 ms` | `44` | Complete, accurate, lowest token count |
| Groq `openai/gpt-oss-20b` | `200` | `564 ms` | `175` | Truncated at `max_tokens: 80` (reasoning overhead) |
| OpenRouter `openrouter/free` (`recursive/flint-v1.1:free`) | `200` | `2,505 ms` | `106` | Empty visible text at `max_tokens: 80` (reasoning overhead) |

### C. Authenticated Staging Smoke (`38/38` PASS · `2026-12-29T04:56:48.714Z`)
Target: `https://astrasai-website-git-staging-varadaraju-n-ys-projects.vercel.app` (`authenticated: true`)
- **Routes:** `38 / 38` clean (`0` route issues, `0` console/page errors, `0` overflow, `1` `<main>`, `0` broken images).
- **API Spot Checks (`5 / 5`):**
  - `[200] GET /api/gateway/models`
  - `[200] GET /api/workspaces`
  - `[200] GET /api/observability/snapshot`
  - `[405] GET /api/mcp (expect 405)`
  - `[200] POST /api/mcp tools/list`
- **Firestore Composite Indexes:** **7/7 `READY`** on both `astras-ai-staging` and `astras-ai-main` (re-verified via `gcloud firestore indexes composite list` on 2026-12-31, including `rag_workspaces` `['enterpriseWorkspaceId', 'updatedAt', '__name__']`).

### D. Remaining Operator / Live Checks Before Any `main` Merge

1. **Multi-role RBAC & cross-tenant acceptance:**
   - **Verified live (`editor`):** Recorded in `docs/v4.2/STAGING_EDITOR_RBAC_RESULT.json` (`2026-12-29T15:44:45Z`, `astras-ai-staging`): `POST /api/workflows/defs` → `201`, `POST /api/approvals/{runId}/decision` (with `workflow_studio` temporarily enabled and restored) → `403` (`"Admin or owner role required to approve gated actions."`).
   - **Still pending (`owner` / `admin` / `viewer` / `non-member`):** `.env.staging.local` contains email addresses for those accounts but only `STAGING_EDITOR_PASSWORD` is configured, so negative/positive live runs for `viewer`, `non-member`, `owner`, and `admin` still require interactive browser sign-in via `node scripts/staging-smoke.mjs` or isolated staging-only credentials.
2. **Low-token reasoning note:** Ensure reasoning models (`openai/gpt-oss-20b`, `openrouter/free`) receive sufficient `max_tokens` headroom, or prefer Cloudflare `llama-3.1-8b` / Gemini `3.1-flash-lite` for short responses.
3. **Production release order** (`main` untouched): review `deploy-firestore.yml` & `deploy-backend.yml` (zero-traffic canary configured), confirm Pillow `13.0.0` `CVE-2026-137940` exception, and verify CI passes on the final pushed `staging` SHA.
