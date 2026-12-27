# Astras AI Enterprise OS — Final Independent Release Gate Report

- **Evaluated Commit:** `47547b3d3030fef71e48047bb68634b63d0e3b7c` (`staging`, in sync with `origin/staging`)
- **Production Branch:** `main` (`origin/main` @ `fd839f1`) — **strictly untouched**
- **Audit Date:** 2026-12-28
- **Expenditure Constraint:** **₹0 additional spend** (no new paid resources, no billing changes, no customer data used)
- **Method:** Independent source-code reading, regression-test inspection, read-only live `gcloud` inspection, unauthenticated HTTP probes, and SSOT re-audit across all 160 concepts. **Zero prior summary claims were trusted without direct code or runtime evidence.**

---

## Executive Verdict

> **RELEASE VERDICT: `NO-GO` FOR PRODUCTION (`main`) MERGE & LAUNCH** *(Code-side P1 blockers patched in follow-up commit — see Section 13 Addendum below)*
>
> **CI & baseline engineering status is green** (`CI #40` passed `3/3` jobs on `47547b3`, `0` `npm audit` vulnerabilities on `staging`, `6/6` Firestore composite indexes `READY` on both projects, `23/23` Playwright E2E smoke tests, `2/2` Redis concurrency, `4/4` Firestore emulator tests).
>
> **However, passing CI does NOT prove enterprise production readiness.** Independent verification at `47547b3` confirmed:
> 1. **CRITICAL / P1 Security Gaps Still Open:**
>    - **`F-03` HITL Approval Bypass & Tampering:** Client can supply `requiresApprovalForActions: false` to `/api/orchestrator/run`; personal runs lack reviewer-role checks; workspace checkpoints are keyed by creator UID (preventing peer-admin approval); workflow/orchestrator resume does not verify `ckpt.payloadHash` or restore checkpointed `task`/`agent`; non-atomic `GET`+`DEL` allows concurrent replay.
>    - **`F-05` Misleading `'confirmed_free'` Cost Claim:** `resolveCostStatus()` returns `'confirmed_free'` and `resolveActualCostUsd()` returns `0` **solely** from `ALLOW_PAID_INFERENCE !== 'true'` — with zero provider billing verification. `gateway/chat/route.ts:87` also hardcodes `actualCostUsd: 0` on error, and `WorkflowStudioView`/`AgentStudioView` hardcode `Actual Cost: ₹0`.
>    - **Staging → Production Isolation Risk (Item 5):** Local `.env.local` points directly to **`FIREBASE_PROJECT_ID=astras-ai-main`**, **`NEXT_PUBLIC_FIREBASE_PROJECT_ID=astras-ai-main`**, and the **production** `astras-ai-main` Cloud Run URL. `astras-ai-staging` has **`billingEnabled: false`** and **no Cloud Run service** (`run.googleapis.com` disabled).
>    - **Production Billing Exposure (`astras-ai-main`):** **`billingEnabled: true`** (Blaze/billed GCP project) with Cloud Run IAM set to **`allUsers` → `roles/run.invoker`**, guarded only by `X-Internal-Secret`.
> 2. **Data Protection & Rollback Gaps (Item 10):** Both `astras-ai-main` and `astras-ai-staging` have **`DELETE_PROTECTION_DISABLED`**, **`POINT_IN_TIME_RECOVERY_DISABLED`**, and **`0` Firestore backup schedules**.
> 3. **UI / Accessibility / Studio Defects (Item 8 & `F-23`):** Dark mode `[data-theme='dark'] .workspace-surface` omits `.bg-[#F7FAFB]`/`.bg-[#EDF4F6]` overrides, causing **1.09:1 unreadable contrast** (`#e6f2f6` on `#F7FAFB`); `localStorage` theme is write-only; all 8 `/workspace/**/page.tsx` pages produce duplicate `| Astras AI | Astras AI` titles; `imageGenerator.ts:238` still misses the `CLOUDFLARE_API_TOKEN` fallback added in `78ca51f`.
> 4. **Unavailable Verification (Honest Gaps):**
>    - **Authenticated staging E2E tests** with distinct roles (`owner`, `admin`, `member`, `viewer`, `non-member`) were **NOT executed** (no isolated staging test accounts/tokens available in this shell).
>    - **Provider billing dashboards** (Groq, Gemini, OpenRouter, Cloudflare) were **NOT verifiable** from shell.
>    - **GitHub Code Scanning alert (`1` open)** was **NOT inspectable** from shell (`gh` CLI not installed).

---

## 1 & 2. Independent Verification of `F-01` through `F-25`

### Classification Breakdown (`25` total findings)
| Classification | Count | Findings |
| --- | ---: | --- |
| **FULLY RESOLVED** | **2** | `F-04`, `F-09` |
| **PARTIALLY RESOLVED** | **20** | `F-01`, `F-02`, `F-03`, `F-06`, `F-07`, `F-08`, `F-10`, `F-11`, `F-12`, `F-13`, `F-14`, `F-15`, `F-16`, `F-17`, `F-18`, `F-19`, `F-20`, `F-21`, `F-23`, `F-24` |
| **UNRESOLVED / MISLEADING LABEL** | **1** | `F-05` *(env flag mislabeled as `'confirmed_free'`)* |
| **DOCUMENTED RISK (Accepted/Architectural)** | **2** | `F-22`, `F-25` |

### Detailed Finding Matrix

| ID | Area | Status | Verified Controls & Tests | Remaining Gaps / Exact Locations |
| --- | --- | --- | --- | --- |
| **F-01** | Global ₹0 Lock (TS + Python) | **PARTIALLY RESOLVED** | All TS outbound LLM/embed/image/STT routes call `reserveProviderCall`/`reserveModelCall`/`isApprovedFreeModel`; Python checks `ALLOW_PAID_INFERENCE` + allowlist in `llm_providers.py:124,190` (`tests/sprint-a-security.test.ts`, `backend/tests/test_paid_lock.py`). | `imageGenerator.ts:277` reserves 1 unit then tries up to 4 fallback models without per-fallback `reserveModelCall`; `rag-widget-chat/route.ts:225,317` & `whatsapp/handlers.ts:189,242` skip separate `reserveModelCall`/kill-switch on chat model; `backend/app/services/tts_provider.py:34` (`edge_tts`) has no lock; Python has no kill switch/daily budget/`confidential` gate; `imageGenerator.ts:238` reads only `CLOUDFLARE_AI_API_TOKEN`. |
| **F-02** | Tenant Isolation & Idempotency | **PARTIALLY RESOLVED** | Keys scoped by `userId`+`workspaceId`+hash in `workflows/engine.ts:71-104`; `persistentState.ts` uses `SET NX EX` & fails closed in prod/preview (`tests/sprint-a-security.test.ts`, `tests/sprint-b2-deltas.test.ts`). | `computeCanonicalPayloadHash` (`workflows/engine.ts:52-69`) uses plain `JSON.stringify` (non-canonical key order) & omits `forceConfidential`; `finally` (`workflows/engine.ts:804-807`) runs plain `DEL` without `ownerToken` Lua check; `saveReceipt` `{ ok: false }` ignored (`workflows/engine.ts:752,801`); checkpoint consume is non-atomic `GET`+`DEL`. |
| **F-03** | HITL Approval Bypass | **PARTIALLY RESOLVED** *(P1 blocker)* | First-call `approvalDecision` rejected (`400`) on `/api/orchestrator/run` & `/api/workflows/run`; dedicated `POST /api/approvals/[runId]/decision` requires persisted checkpoint (`tests/sprint-a-security.test.ts`, `tests/sprint-b2-deltas.test.ts`). | Client can send `requiresApprovalForActions: false` (`orchestrator/types.ts:71`); personal runs skip reviewer role check (`approvals/[runId]/decision/route.ts:69-84`); workspace checkpoints keyed by creator `uid` (blocks peer-admin approval, enforces self-approval); workflow resume skips `ckpt.payloadHash` validation (`workflows/engine.ts:472-498`); orchestrator resume reuses client `input.task`/`input.agent`; non-atomic `GET`+`DEL` replay race. |
| **F-04** | Observability AuthZ | **FULLY RESOLVED** | `/api/observability/snapshot` enforces `requireActiveUser(req, 'admin')` (`L18`); `/api/workspaces/[workspaceId]/metrics` enforces auth + membership + `members:read` (`tests/sprint-a-security.test.ts`, `tests/sprint-b2-deltas.test.ts`, `tests/e2e/workspace.spec.ts`). | Minor hygiene: dead `&& auth.user.role !== 'admin'` branch (`snapshot/route.ts:24`); no rate limit on metrics `GET`. |
| **F-05** | Cost Integrity & `'confirmed_free'` | **UNRESOLVED / MISLEADING LABEL** *(P1 blocker)* | `resolveActualCostUsd()` returns `null` when `ALLOW_PAID_INFERENCE=true`; `ObservabilityView.tsx` uses USD labels. | `resolveCostStatus()` (`providerBudget.ts:194-196`) returns **`'confirmed_free'`** and `actualCostUsd: 0` **solely** from `ALLOW_PAID_INFERENCE !== 'true'` with zero billing verification; `gateway/chat/route.ts:87` hardcodes `actualCostUsd: 0` on error; `PlaygroundView.tsx:30,121` types `number` (not `number \| null`); `WorkflowStudioView`/`AgentStudioView` hardcode `Actual Cost: ₹0`. |
| **F-06** | `env.ts` Parsing | **PARTIALLY RESOLVED** | `parseServerEnvFieldByField` (`src/lib/env.ts:37-59`) preserves valid keys; malformed `ALLOW_PAID_INFERENCE` defaults to `'false'`. | `CLOUDFLARE_*`, `AI_GLOBAL_KILL_SWITCH`, `AI_DISABLED_PROVIDERS`, `PROVIDER_*_LIMIT_PCT`, `WHATSAPP_*`, and `QSTASH_*` bypass `serverEnvSchema` (read raw from `process.env`). |
| **F-07** | Privacy / OpenRouter / PII | **PARTIALLY RESOLVED** | All OpenRouter calls (TS + Python) send `provider: { data_collection: 'deny' }`; orchestrator redacts `task`, `instructions`, and `compacted`. | `MODEL_FREE_TIER_LIMITS` omits `trainsOnData` for `groq`/`openrouter` (`undefined` treated as non-training in `isApprovedFreeModel`); `openrouter/free` routes to third-party free endpoints; `redactSensitivePromptText` only masks cards/Aadhaar; `brand-snapshot`, `doc-structure`, `marketing-run`, `parse-file` OCR, `voice-transcribe` summary, `whatsapp/handlers.ts:367`, and `demo.py` skip `redactPiiText`; emails unredacted by default. |
| **F-08** | Awaited Redis Writes, CF Tokens, Per-Model TPD & Lua TPM | **PARTIALLY RESOLVED** | Atomic Redis `RESERVE_TPM_LUA` (`providerBudget.ts:150-166`); CF text estimates tokens; `executeGatewayChat` awaits `recordProviderTokens(provider, totalTokens, model)`. | **All non-gateway outbound paths** fire-and-forget `void recordProviderTokens(provider, totalTokens)` **omitting `model`** (per-model TPD/TPM unincremented outside gateway); `retryAfter === 60` quirk mislabels `:00` TPM block as `'unavailable'`. |
| **F-09** | MCP Client Hardening | **FULLY RESOLVED** | `src/lib/agent/mcp/client.ts` enforces HTTPS + allowlist, `resolvePublicHost` + `pinnedAddressLookup`, 3xx block, `application/json`, streaming `128 KB` abort, JSON-RPC 2.0 validation (`tests/sprint-b-hardening.test.ts`). | Note: client remains orphaned (0 non-test callers in `src/`); see `F-17`. |
| **F-10** | Rate Limits & `failClosed` | **PARTIALLY RESOLVED** | `failClosed: true` on `/api/mcp`, `/api/evals/run`, `/api/approvals`, `/api/gateway/chat`, `/api/orchestrator/run`, `/api/workflows/run`, workspace mutations, `rag-url`, `rag-leads`, `rag-widget-chat`, `doc-export`, Office `parse-file`, `agent/run` model/image paths. | Legacy tool/account/admin/auth/contact/preview mutations omit `failClosed: true` (memory fallback on Redis outage); `workspaces/[workspaceId]/route.ts:23` `GET` shares `'ws-mutate'` bucket; `workspaces` `GET`, `members` `GET`, `audit` `GET`, `metrics` `GET` lack rate limits. |
| **F-11** | Workspace RBAC & Atomicity | **PARTIALLY RESOLVED** | `updateWorkspaceSettings`, `upsertWorkspaceMember`, `removeWorkspaceMember` run inside `db.runTransaction` + `appendAuditInTransaction`; `canRemoveWorkspaceMember` blocks peer/higher removal (`tests/sprint-b-hardening.test.ts`, `tests/phase1-workspace.test.ts`). | `createWorkspaceWithOrg` (`store.ts:109-124`) logs audit outside `batch.commit()`; `upsertWorkspaceMember` doesn't re-check `canAssignWorkspaceRole`; `getUserByEmail` skipped if `!adminAuth`; paged `listWorkspaceAuditEntries(afterSeq > 0)` skips SHA-256 entry hash recomputation. |
| **F-12** | Firestore Rules Emulator Tests | **PARTIALLY RESOLVED** | CI `integration` job runs **4/4** emulator tests covering `users`, `saved_previews`, `orgs`, `workspaces`, `workspace_members`, `workspace_audit_logs`, partial `account_deletions`. | **Not tested in emulator:** `rag_workspaces`, `rag_chunks`, `rag_widgets`, `rag_leads` (PII), `rag_eval_cases`, `usage_events`, `daily_quotas`, `tool_runs`, `system_settings`, `admin_logs`. |
| **F-13** | MCP Protocol Compat | **PARTIALLY RESOLVED** | `202` on notifications, batch cap (`10`), `Mcp-Protocol-Version` check (`tests/sprint-b-hardening.test.ts`, `tests/e2e/workspace.spec.ts`). | Header-vs-body version mismatch (`server.ts:126` hardcodes `2026-07-28`); `prompts/get` skips required-arg check if `arguments` omitted (`server.ts:252`); `meta:` vs `_meta:`; no `Origin` check; `GET /api/mcp` returns JSON rather than `405`. |
| **F-14** | Workflow Engine | **PARTIALLY RESOLVED** | Bounded `loop` (`1–5`), honest `notification` draft & `http_request` fail-closed, schema checks for `audit_seo_html`/`audit_invoice_csv` (`tests/sprint-c-wiring.test.ts`). | Conditional skip is **1-hop only** (`workflows/engine.ts:759-774`, downstream branch nodes still run); `hasGlobalFallbackHandler` triggers globally if any handler has no incoming edges; `hadRecoverableError` is run-wide scalar; `WORKFLOW_TEMPLATES[1]` lacks `true`/`false` edge labels. |
| **F-15** | UI / Backend Wiring | **PARTIALLY RESOLVED** | ReactFlow editing + content-hash `idempotencyKey`, Agent JSON import & tool inputs, signed-in eval API wiring, updated `/workspace` copy. | Hardcoded `Actual Cost: ₹0` (`WorkflowStudioView:402`, `AgentStudioView:473`); `flowEdges` omits `label: e.label`; no node/edge config editor UI; `409` conflict message hidden when `nodeLogs` empty; silent `/api/mcp` catch in Agent Studio; guest evals run locally; `team-management` points to `#organization`. |
| **F-16** | Observability Truthfulness | **PARTIALLY RESOLVED** | Tracks `lastRedisFailureMs`/`lastRedisSuccessMs` for `'redis' \| 'redis-degraded' \| 'local-fallback'`. | Module-level per-instance state; only updated in `recordProviderTokens` and `reserveMinuteTokensAtomic` — **not** by `tripModelCooldown`, `isModelOnCooldown`, `getCounterByKey`, or `rateLimit.ts`. |
| **F-17** | Orphans & Feature Flags | **PARTIALLY RESOLVED** | 5/10 flags enforced server-side (`workspace_os` POST, `playground`, `agent_studio`, `workflow_studio`, `eval_studio`); latency ring buffer wired. | `docVersioning.ts` & `mcp/client.ts` orphaned; `computeTtftMs` unused; `observability` flag check is dead/unreachable (`snapshot/route.ts:24`); `mcp_hub`, `model_lab`, `security_lab`, `dark_mode` unenforced. |
| **F-18** | Compose & Prometheus | **PARTIALLY RESOLVED** | All 6 services bound to `127.0.0.1` with `mem_limit` and version tags (`docker-compose.local.yml`). | Version tags not SHA digests; no FastAPI `/metrics` endpoint (scrape commented out in `infra/prometheus.local.yml`). |
| **F-19** | Member Verification | **PARTIALLY RESOLVED** | `getUserByEmail` + UID match enforced when Admin Auth exists (`members/route.ts:82-98`). | No invite/acceptance consent flow; silently skipped if `!adminAuth`; no unit test for `getUserByEmail` branch. |
| **F-20** | Docs Depth & Accuracy | **PARTIALLY RESOLVED** | 7 runbooks expanded (46–72 lines each), honest on ₹0/GPU limits; `concepts-160.json` SSOT gate in CI. | Stale statements in `KNOWN_LIMITATIONS.md` (lines 39, 42), `API_SPECIFICATION.md` (line 53), `CONCEPT_COVERAGE_160.md` (top table), and `TEST_STRATEGY.md` (file counts). |
| **F-21** | Python Pins & `pip-audit` | **PARTIALLY RESOLVED** | All 13 top-level deps exact-pinned; `pypdf==7.4.2` resolved **104/105** advisories; **CI upgraded from `continue-on-error: true` to blocking `--ignore-vuln CVE-2026-137940` gate**. | Transitive `pillow==13.0.0` (from `reportlab==4.5.1`/`python-pptx`) has no upstream fix yet (`CVE-2026-137940`, `ImageMath` unused in `backend/app/`). |
| **F-22** | CSP & `/demo-preview` | **DOCUMENTED RISK** | Relaxed CDN CSP scoped strictly to `/demo-preview` & `/dashboard`; iframe keeps `sandbox="allow-scripts"` only (`PreviewStage.tsx:211`). | `'unsafe-inline'` retained in `script-src`/`style-src` (no nonce middleware). |
| **F-23** | Dark Mode (Workspace) | **PARTIALLY RESOLVED** *(WCAG AA defect)* | Opt-in `[data-theme='dark']` CSS toggle wired in `WorkspaceShell.tsx`. | **Severe contrast defect:** `.bg-[#F7FAFB]`/`.bg-[#EDF4F6]` not overridden → **1.09:1** text contrast (`#e6f2f6` on `#F7FAFB`); `#0C7C92` (3.19:1), `#be123c` (2.47:1), `#9A5B10` (2.87:1) fail AA; ReactFlow inline light node styles; `localStorage` is write-only; `dark_mode` flag ignored. |
| **F-24** | Red-Team OWASP Labels | **PARTIALLY RESOLVED** | `LLM03` & `LLM10` honestly downgraded to `'partial'` (`tests/sprint-c-wiring.test.ts`). | `LLM05` (Output Handling) & `LLM06` (Excessive Agency) remain `'mitigated'` without automated red-team coverage of sanitizer or `ACTION_INTENT_RE` regex boundaries. |
| **F-25** | Cloud Run Ingress | **DOCUMENTED RISK** | Constant-time `hmac.compare_digest` on `X-Internal-Secret` (`401`/`503` fail-closed); live `GET /tts/voices` (no secret) verified **HTTP `401`**; scaling pinned (`max-instances 5`, `concurrency 64`, `512Mi`, `60s`) in `deploy-backend.yml`. | Live `astrasai-backend` IAM is `allUsers` → `roles/run.invoker` (cold-start/DoS exposure on billed `astras-ai-main` project); static `GCP_SA_KEY` rather than WIF. |

---

## 3 & 4. Authenticated Staging Tests, Isolation & Concurrency

| Check Area | Evidence / Status | Verdict |
| --- | --- | --- |
| **Authenticated multi-role staging tests** (`owner`/`admin`/`member`/`viewer`/`non-member`) | No authorized isolated staging test accounts or Firebase ID tokens available in this execution environment. | **NOT EXECUTED (REQUIRED BEFORE `GO`)** |
| **Unauthenticated staging fail-closed probe** | Live `GET /api/observability/snapshot` → **`401`**; `POST /api/mcp` (`{}`) → **`400`** on `https://astrasai-website-git-staging-varadaraju-n-ys-projects.vercel.app`. | **PASS** |
| **Redis concurrency & recovery** | `tests/redis-concurrency.integration.test.ts` (**2/2**) passed live locally (Docker `redis:7-alpine`, `redis-cli 7.4.12`) AND in CI `#40` (`Integration` job). Note: bridges `fetch` to local `redis-cli`, not live Upstash REST. | **PASS (local/CI) · Live Upstash Pending** |
| **Firestore rules emulator** | `tests/firestore-rules.emulator.test.ts` (**4/4**) passed in CI `#40` (JDK 25 + `firebase-tools@16.0.1`). Covers `users`, `saved_previews`, `orgs`, `workspaces`, `workspace_members`, `workspace_audit_logs` only (missing `rag_*` & ops collections). | **PASS (partial coverage)** |
| **Playwright E2E smoke** | `npm run test:e2e` (**23/23** in `4.3s`) passed across legacy + all 8 `/workspace/**` pages (unauthenticated). | **PASS (unauthenticated)** |
| **HITL / Replay / Tenant Isolation** | Unit/route tests pass, **but code audit found `F-02`/`F-03` edge cases** (see Section 2). | **PARTIAL (`F-03` P1 blocker)** |

---

## 5. Staging → Production Isolation Check (Item 5)

| Resource | Observed State (Direct Evidence) | Isolation Verdict |
| --- | --- | --- |
| **Local `.env.local`** | `FIREBASE_PROJECT_ID=astras-ai-main`, `NEXT_PUBLIC_FIREBASE_PROJECT_ID=astras-ai-main`, `FASTAPI_URL=https://<redacted>.asia-south1.run.app` (prod Cloud Run). | **FAIL / AT RISK** (local tests hit prod project unless overridden) |
| **GCP Staging Project (`astras-ai-staging`)** | `billingEnabled: false`, Firestore `(default)` exists (`asia-south1`, 6/6 indexes `READY`), `run.googleapis.com` **NOT enabled** (no staging Cloud Run service). | **PARTIAL** (Firestore isolated; no separate staging FastAPI backend) |
| **Vercel Preview Env Vars** | Cannot be inspected from shell (no Vercel CLI/token). | **UNVERIFIED** (operator must confirm `FIREBASE_PROJECT_ID=astras-ai-staging`, separate Upstash Redis DB, and no prod `FASTAPI_URL`) |

---

## 6. Zero-Cost Provider Billing Validation (Item 6)

> **Policy rule honored:** Cost is **NOT** classified as confirmed free solely because `ALLOW_PAID_INFERENCE=false`.

| Provider / Platform | Billing / Free-Tier Verification Status | Evidence |
| --- | --- | --- |
| **GCP `astras-ai-main`** | **`billingEnabled: true` (BILLED / Blaze)** | Live `gcloud billing projects describe astras-ai-main` |
| **GCP `astras-ai-staging`** | **`billingEnabled: false` (FREE / Spark)** | Live `gcloud billing projects describe astras-ai-staging` |
| **Groq** | **UNVERIFIED** (dashboard not accessible from shell) | Must verify Free tier & no payment method in console |
| **Google AI Studio (Gemini)** | **UNVERIFIED** (dashboard not accessible from shell) | Must confirm API key is not linked to a billed Cloud project |
| **OpenRouter** | **UNVERIFIED** (dashboard not accessible from shell) | Must confirm `$0` credit balance & no auto top-up |
| **Cloudflare Workers AI** | **UNVERIFIED** (dashboard not accessible from shell) | Keys exist in `.env.local`; must confirm Workers Free plan |
| **Application Cost Label (`F-05`)** | **NON-COMPLIANT** | `providerBudget.ts:194-196` reports `'confirmed_free'` purely from `ALLOW_PAID_INFERENCE !== 'true'`. Must be renamed to `'policy_free_only'` / `'unverified_free_policy'` until billing verification exists. |

---

## 7. Vulnerability Regression Gate & Code Scanning (Item 7)

- **npm (`staging`):** `npm audit --audit-level=low` → **`0` vulnerabilities**; CI runs blocking `npm audit --omit=dev --audit-level=critical`. *(GitHub's `103` Dependabot alerts belong to `origin/main`'s old `next ^14.2.5` lockfile.)*
- **Python (`backend/requirements.txt`):**
  - `pypdf==5.9.0` → **`7.4.2`** eliminated **`104/105`** `pip-audit` advisories.
  - **Regression gate tightened in `.github/workflows/ci.yml`:** Removed `continue-on-error: true` and switched to a **blocking** gate:
    ```bash
    pip-audit -r requirements.txt --ignore-vuln CVE-2026-137940 --desc on
    ```
  - **Explicitly Documented Exception (Re-evaluate on `pillow > 13.0.0`):**
    - **`CVE-2026-137940` (`pillow==13.0.0`):** Latest release on PyPI; transitive dependency of `reportlab==4.5.1` / `python-pptx==1.0.2`. `ImageMath` (the affected module) has **0 references** in `backend/app/` or `backend/tests/`. Any *new* Python vulnerability will now fail CI.
- **GitHub Code Scanning (`1` open alert):** **UNAVAILABLE FROM SHELL** (`gh` CLI not installed). Must be inspected and triaged in GitHub → Security → Code scanning before `GO`.

---

## 8. Existing Astras AI Studios Regression Check (Item 8)

- **Healthy:** All 9 routes under `src/app/tools/*`, `src/app/tools/page.tsx`, `src/app/agent/page.tsx`, and `src/app/demo-preview/page.tsx` compile cleanly (`103/103` Next.js build), retain single `<main>` owned by `src/app/layout.tsx`, and preserve `sandbox="allow-scripts"` without `allow-same-origin` (`PreviewStage.tsx:211`).
- **Two regressions/bugs confirmed:**
  1. `src/lib/agent/imageGenerator.ts:238` still checks only `CLOUDFLARE_AI_API_TOKEN` (missing the `CLOUDFLARE_API_TOKEN` fallback added to `router.ts` & `execute.ts`).
  2. All 8 `src/app/workspace/**/page.tsx` pages produce duplicate **`| Astras AI | Astras AI`** `<title>` tags due to `src/app/layout.tsx:55` template composition.

---

## 9. Re-Audited 160-Concept SSOT (`docs/concepts-160.json`)

Re-audited all 160 concepts directly against `47547b3` source and test evidence. Updated **42 entries** (3 upgrades `PLANNED → UNVERIFIED`, 3 downgrades `VERIFIED → UNVERIFIED`, 36 evidence refreshes) and validated via `node scripts/check-concepts.mjs`.

| Status | Previous (`ed51579`) | Updated (`47547b3`) | Delta | % of 160 |
| --- | ---: | ---: | ---: | ---: |
| `VERIFIED` | 38 | **35** | **-3** | **21.88%** |
| `UNVERIFIED` | 55 | **61** | **+6** | **38.13%** |
| `LAB` | 11 | **11** | 0 | **6.88%** |
| `SIM` | 3 | **3** | 0 | **1.88%** |
| `PLANNED` | 50 | **47** | **-3** | **29.38%** |
| `BLOCKED` | 3 | **3** | 0 | **1.88%** |
| **TOTAL** | **160** | **160** | **0** | **100.00%** |

- **Upgraded (`PLANNED → UNVERIFIED`):** `#19 Metrics`, `#74 State & Checkpoints`, `#108 Throughput & Latency`.
- **Downgraded (`VERIFIED → UNVERIFIED`):** `#15 WebSockets/SSE` (`/api/ask` is `text/plain`, no SSE test, no WS), `#26 Temperature/Top-p` (`0` tests asserting clamping/forwarding), `#29 Structured Outputs` (`0` tests asserting `jsonMode`, Cloudflare ignores it, output JSON unvalidated).

---

## 10 & 11. Deployment, Backup, Rollback, Monitoring & Production Impact

| Area | Live Verified State | Risk / Impact |
| --- | --- | --- |
| **`origin/main` → `origin/staging` Diff** | **`529 files changed, +74,397 / -12,990`** (`Next.js 14 → 16`, `React 18 → 19`, new `backend/`, `firestore.rules`, `firestore.indexes.json`, 14 Enterprise OS modules). | **High blast radius** — requires staged canary/smoke checklist before switching production traffic. |
| **Firestore `astras-ai-main`** | `6/6` composite indexes **`READY`**; `deleteProtectionState: DELETE_PROTECTION_DISABLED`; `pointInTimeRecoveryEnablement: POINT_IN_TIME_RECOVERY_DISABLED`; **`0` backup schedules**. | **High data-loss risk.** Enabling delete protection is free (₹0); PITR/scheduled backups require Blaze cost approval (respect ₹0 policy). |
| **Firestore `astras-ai-staging`** | `6/6` composite indexes **`READY`**; `firestore.rules` deployed; `DELETE_PROTECTION_DISABLED`; `POINT_IN_TIME_RECOVERY_DISABLED`. | Acceptable for non-prod test data once isolated from prod. |
| **Cloud Run `astrasai-backend` (`astras-ai-main`)** | `100%` traffic on `astrasai-backend-00003-qsk` (`2026-12-25`, `maxScale: 3`, `concurrency: 80`, missing `/generate-demo`); previous revisions `00002-9wr` & `00001-sl2` ready for rollback via `gcloud run services update-traffic`. Uptime check + alert **`ENABLED: True`**. IAM: `allUsers` → `roles/run.invoker`. | Merging `staging` → `main` triggers `deploy-backend.yml` (`max-instances 5`, `concurrency 64`, `512Mi`, `60s`, new routes including `/generate-demo`). Ensure `FASTAPI_SHARED_SECRET` remains set on revision and verify GCP budget alerts on billed `astras-ai-main`. |
| **Rollback Procedures** | Documented in `docs/DEPLOYMENT_RUNBOOK.md` & `docs/DISASTER_RECOVERY.md` (Vercel instant rollback, Cloud Run revision traffic shift, `git revert` on rules). | **No automated restore drill executed** (and `0` backup schedules exist). |

---

## 12. Required Actions to Reach `GO`

**P1 Security / Integrity Blockers (Code):**
1. **`F-03` HITL Hardening:** Remove client-controllable `requiresApprovalForActions: false` bypass; key workspace checkpoints by `(workspaceId, runId)` with `actorUid !== ckpt.userId` (and define non-self reviewer rule for personal runs); enforce `ckpt.payloadHash` equality on workflow resume & restore `task`/`agent` from checkpoint on orchestrator resume; consume checkpoints atomically via Redis Lua `GETDEL`.
2. **`F-05` Honest Cost Labels:** Rename `'confirmed_free'` → `'policy_free_only'` / `'unverified_free_policy'` (or reserve `'confirmed_free'` strictly for verified billing state); stop hardcoding `actualCostUsd: 0` in `gateway/chat/route.ts:87` and `PlaygroundView.tsx:121`, and replace hardcoded `Actual Cost: ₹0` in `WorkflowStudioView`/`AgentStudioView`.
3. **`F-08` Per-Model Token Accounting:** Await & pass `model` to `recordProviderTokens(...)` in all non-gateway outbound paths.
4. **`F-02` Lock & Hash Safety:** Canonical sorted JSON hash including `forceConfidential`; Lua owner-token `DEL` on lock release; surface `saveReceipt` failures.
5. **`F-23` Dark Mode AA Fix + `/workspace/**` Titles + `imageGenerator.ts` Token:** Override `.bg-[#F7FAFB]`/`.bg-[#EDF4F6]` and semantic accent colors in `[data-theme='dark'] .workspace-surface`, read `localStorage` on mount, drop duplicate `| Astras AI` on `/workspace/**/page.tsx`, and unify `imageGenerator.ts:238` token fallback.

**P1 Infrastructure / Release Gates (Operator):**
6. **Confirm Staging Isolation:** Verify Vercel Preview env vars point strictly to `astras-ai-staging`, a separate Upstash Redis database, and no prod Cloud Run URL (and update local `.env.local` away from `astras-ai-main` when testing).
7. **Enable Free Firestore Delete Protection** on `astras-ai-main` (`gcloud firestore databases update --database="(default)" --project=astras-ai-main --delete-protection`).
8. **Verify Provider Billing Dashboards** (Groq, Gemini, OpenRouter, Cloudflare) + set a ₹0/minimal GCP budget alert on billed `astras-ai-main`.
9. **Execute Authenticated Multi-Role Staging Smoke Tests** (isolated test accounts only) and triage the `1` open GitHub Code scanning alert.
10. **Expand `F-12` Emulator Coverage** to `rag_workspaces`, `rag_chunks`, `rag_widgets`, `rag_leads`, `rag_eval_cases`, and internal ops collections.

---

## 13. Post-Audit P1 Code Hardening Addendum (2026-12-28)

The following code-side P1 blockers identified in Sections 1–12 have been **patched and verified on `staging`** (keeping `NO-GO` strictly for the remaining operator/infrastructure gates: staging isolation, `astras-ai-main` delete protection/backup posture, provider billing dashboard confirmation, multi-role authenticated staging smoke tests, and `1` open GitHub Code scanning alert):

- **`F-02` (Idempotency & Locks):** Added recursive sorted-key `canonicalizeValue()` + `forceConfidential` to `computeCanonicalPayloadHash`, added Lua owner-token `releasePersistentLock()` and atomic Lua `consumePersistentJson()` in `src/lib/security/persistentState.ts`, and logged `{ ok: false }` receipt failures in `src/lib/workflows/engine.ts`.
- **`F-03` (HITL Approval Hardening):** Enforced server-side `ACTION_INTENT_RE` gate regardless of client `requiresApprovalForActions`; persisted full orchestrator checkpoint (`task`, `agentInstructions`, `agentTier`, `confidentialOnly`, `expiresAt`) and restored immutable checkpoint values on resume; keyed workspace checkpoints by `(workspaceId, runId)` with creator self-approval blocked (`separation of duties`); required platform `admin` for personal gated approvals in `POST /api/approvals/[runId]/decision`; validated `ckpt.workflowHash === workflowHash` on workflow resume; switched both engines to atomic `consumePersistentJson()`.
- **`F-05` (Honest Cost Labels):** Renamed `CostStatus` `'confirmed_free'` → `'policy_free_only'` (`Free-Only Policy (Billing Unverified)`); fixed `gateway/chat/route.ts` error response to propagate `result.actualCostUsd ?? null`; typed `PlaygroundView.tsx` `actualCostUsd: number | null`; replaced hardcoded `Actual Cost: ₹0` in `WorkflowStudioView.tsx` and `AgentStudioView.tsx` with dynamic USD status labels.
- **`F-08` (Per-Model Token Accounting):** Awaited and passed explicit `model` IDs to `recordProviderTokens(...)` across all non-gateway tool/lib outbound callers (`rag-widget-chat`, `voice-transcribe`, `parse-file`, `doc-structure`, `marketing-run`, `brand-snapshot`, `localGenerator`, `imageGenerator`, `llmRouter`, `whatsapp/handlers`). *(Sync helpers in `rag-chat` and `responder.ts` remain follow-up.)*
- **`F-23` (Dark Mode AA & Persistence):** Overrode `.bg-[#F7FAFB]`, `.bg-[#EDF4F6]`, `.bg-[#EFF5F7]`, and low-contrast accent text colors (`#0C7C92`, `text-rose-700`, `#9A5B10`/`#C97A1B`) under `[data-theme='dark'] .workspace-surface` in `src/styles/globals.css`, switched ReactFlow node styles to CSS variables, and persisted dark mode across reloads via `useSyncExternalStore` in `WorkspaceShell.tsx`.
- **Studio / Metadata Fixes:** Removed duplicate `| Astras AI` suffixes across all 8 `src/app/workspace/**/page.tsx` pages; unified `imageGenerator.ts:238` to accept `CLOUDFLARE_AI_API_TOKEN || CLOUDFLARE_API_TOKEN`; removed dead `&& auth.user.role !== 'admin'` check in `src/app/api/observability/snapshot/route.ts`; restored 3 stale overwritten files (`src/app/tools/page.tsx`, `ColorThemePicker.tsx`, `ObsidianHero.tsx`).
