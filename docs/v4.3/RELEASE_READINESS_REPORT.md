# Astras AI — Release Readiness Report (Phases 0–3 Local Pass)

> **Date:** 2027-01-01 · **Branch:** `staging` (`6068290` pushed; doc update local)  
> **Decision:** **`HOLD` for `main` Production Merge** · **CI & Local Gates:** **PASS (`₹0` spend, `ALLOW_PAID_INFERENCE=false`)**

---

## 1. Pinned Baseline Evidence

| Artifact | Value |
|---|---|
| `HEAD` / `origin/staging` | `6068290979a404d5bdd0a7eaad58274306adae6f` *(local uncommitted 1A recovery patch + tests + report corrections on top)* |
| `origin/main` | `fd839f1861a64455fd1361c13a3227ed09bbade4` (`91` commits behind `staging`) |
| GitHub Actions `CI` (`6068290`) | [`53116248180`](https://github.com/varadaraju17/astrasai-website/actions/runs/53116248180) — **success** (`Next.js Web`, `FastAPI Backend`, `Integration (Redis & Firestore Emulator)`) |
| Staging `/api/health` | **HTTP `200`** (`status: "ok"`, `backend: "ok"`, `backendLatencyMs: 305`, `aiMaintenance: false`; health payload does not expose commit SHA) |
| Cloud Run (`astras-ai-main`) | `astrasai-backend` — `astrasai-backend-00003-qsk` (`100%` traffic; `billingEnabled: true`) |
| Cloud Run (`astras-ai-staging`) | **Option A accepted (2027-01-01):** `astras-ai-staging` stays `billingEnabled: false` (Spark, `run.googleapis.com` disabled). All tenant data/auth run isolated on `astras-ai-staging`; shared stateless FastAPI (`health`, `demo`, `doc_studio`, `file_parser`, `voice`) served via `astrasai-backend-00003-qsk`. **Gate:** verify frontend/backend contract compatibility with the exact candidate Preview before promotion. |
| Backup / restore target | **Option A accepted (2027-01-01):** Managed Firestore export/GCS restore is **deferred** to V5.0 on `astras-ai-main` (`astras-ai-staging` stays `billingEnabled: false`, `0` GCS buckets). Local `node scripts/backup-restore-check.mjs` (`160 records`, hash `602d777b9d61...`) is **synthetic evidence only**, not a live restore drill. |
| Gmail SMTP vs `/api/contact` | **Direct SMTP acceptance PASS (2027-01-01):** `smtp.gmail.com:587` TLS using `.env.local` creds to `varada883@gmail.com` (`acceptedCount: 1`, `rejectedCount: 0`, `hasMessageId: true`). **Still pending:** deployed `POST /api/contact` end-to-end delivery (routes `to: EMAIL_USER`, `replyTo: submitter`) + confirmed receipt in the test inbox. |
| Historical editor RBAC evidence | `docs/v4.2/STAGING_EDITOR_RBAC_RESULT.json` (`2026-12-29T15:44:45Z`) **predates `6068290`** — carried forward as **historical evidence only**. Rerun required on the exact candidate Preview SHA. |
| Vercel CLI / Preview deployment ID | `vercel` CLI not installed locally; exact Preview URL not pinned in this offline pass |
| Firestore composite indexes | **7/7 `READY`** on both `astras-ai-staging` and `astras-ai-main` |

---

## 2. Blocker Disposition Table

| ID | Sev | Finding | Status | Changed Paths | Acceptance Test & Outcome |
|---|---|---|---|---|---|
| **1A** | **P0** | `POST /api/workflows/runs` previously claimed `status: 'running'` without executing; then after `6068290`, early return on `initialRun.deduplicated` blocked replay of interrupted `queued`/`running` runs and blocked post-execution reconciliation | **FIXED (local, pending push)** | `src/lib/v4/workflowStore.ts`, `src/app/api/workflows/runs/route.ts` | Short-circuit only on terminal/gated states (`completed`, `cancelled`, `awaiting_approval`, `failed`) or duplicate `execute: false`. Replays of `queued`/`running` re-enter `executeWorkflow` (distributed lock → `409` on active conflict; idempotency receipt → single effect + Firestore reconciliation on `200`). Verified by `tests/release-blockers-phase1.test.ts` AND real-engine `tests/workflow-run-recovery-integration.test.ts` |
| **1B** | **P0/P1** | `Number(null ?? '') === 0` turned omitted `lookbackMinutes` into `0`; cursor advanced before batch dispatch completed; DST semantics undocumented | **FIXED (local)** | `src/app/api/automations/cron/route.ts`, `src/lib/v51/cronDispatch.ts`, `src/lib/v51/automations.ts` | `tests/release-blockers-phase1.test.ts` (1B): omitted/`''` → `5`, explicit `'0'` → `0`, malformed → `400`; `deferCommit` defers cursor write until `errors.length === 0`; `America/New_York` spring-forward skips non-existent `02:30` & fall-back generates distinct UUIDs per UTC bucket |
| **1C** | **P1** | Scheduled runs hardcoded `dryRunNoLlm: true` without explicit `executionMode` or UI labelling | **FIXED (local)** | `src/lib/v51/automations.ts`, `src/app/api/automations/schedules/route.ts`, `src/lib/v51/cronDispatch.ts`, `src/components/features/automations/AutomationsSyncView.tsx` | `tests/release-blockers-phase1.test.ts` (1C): defaults to `'simulation'` (`dryRunNoLlm: true`, zero provider calls, labelled `Simulation (₹0 · no AI calls)`). `'live'` rejected (`403` at schedule creation, `live_scheduling_disabled` at dispatch) unless `ALLOW_LIVE_SCHEDULED_AI=true` and `ALLOW_PAID_INFERENCE!==true` |
| **1D** | **P0** | Approval Firestore writeback silently swallowed errors (`.catch(() => {})`), leaving engine resolved while Firestore stayed `awaiting_approval`; no pre-approval `cancelled` / tenant-mismatch guard | **FIXED (local)** | `src/app/api/approvals/[runId]/decision/route.ts`, `src/lib/v4/workflowStore.ts` | `tests/release-blockers-phase1.test.ts` (1D): injected Firestore failure returns `503` + `reconciliationRequired: true`; retry reconciles to `200` using cached engine resolution without re-executing; `cancelled` run returns `409`; `deletionPending` already mapped to `disabled` in `src/lib/auth/session.ts:128` |
| **Prior (`eb3a08f`)** | **P0/P1** | Expiring fenced cron leases, shared RFC-4122 UUIDs across cron/engine/approval, POSIX DOM/DOW OR, multi-bucket lookback, 1,200-schedule rotating cursor | **VERIFIED (local & CI)** | `src/lib/v51/cronDispatch.ts`, `src/lib/v51/automations.ts`, `src/lib/workflows/engine.ts` | `tests/production-blockers-cron.test.ts` (`9/9` pass) + CI `53112672636` green |

---

## 3. Architecture Boundaries & Dependency Audit

- **Authoritative stores:** Firestore (`workflow_defs`, `workflow_runs`, `workspace_schedules`, `system_meta/cron_schedule_cursor`, `workspace_audit_logs`, `privacy_*` — all server-only via Admin SDK, `firestore.rules` default-deny); Redis/local fallback for workflow idempotency receipts, execution locks, and HITL checkpoints (`wf:ckpt:*`).
- **Execution entry points:** `POST /api/workflows/runs` (durable `queued` → `executeWorkflow` → transactional `finalizeWorkflowRunRecord`), `POST /api/workflows/run` (direct engine run), `POST /api/automations/cron` (Phase 1 `cronRecoverable` lease/retry recovery independent of lookback; Phase 2 rotating cursor scan with deferred commit), `POST /api/approvals/[runId]/decision` (tenant/cancel/role recheck + transactional writeback).
- **Feature / policy flags:** `ALLOW_PAID_INFERENCE=false` (strict ₹0), `ALLOW_LIVE_SCHEDULED_AI` (unset/false → simulation-only scheduled runs), `workflow_studio` / `agent_studio` system flags, `CRON_SECRET` (fail-closed `503` if unset).
- **Security invariants verified:** `PreviewStage.tsx:233` `sandbox="allow-scripts"` (no `allow-same-origin`); `shared/demo-prompt.json` === `backend/app/services/demo_prompt.json` (byte-identical); `17/17` outbound AI transport files guarded (`scripts/shield/check-egress.mjs`).
- **Runtime dependency audit (2027-01-01):**
  - `npm audit --omit=dev`: **`0` critical, `0` high, `7` moderate** (build-time `@sentry/nextjs` → `@sentry/node` → `@sentry/bundler-plugins` → `glob`/`minimatch`). Exception: owner = founder/release-owner; re-evaluate on next `@sentry/nextjs` minor/major or before 2027-03-31.
  - `pip-audit -r backend/requirements.txt`: **`1` unpatched transitive advisory (`pillow 13.0.0`, `CVE-2026-137940`, no fixed version listed)**. `PIL`/`ImageMath` is not imported under `backend/app/`. Exception: owner = founder/release-owner; re-evaluate when upstream Pillow publishes a fix or before 2027-03-31.

---

## 4. Integrated Local Verification Results

| Check | Result |
|---|---|
| `npm run format:check` | **PASS** (Prettier) |
| `npx tsc --noEmit` | **PASS** (`0` errors) |
| `npm run lint` | **PASS** (`0` errors) |
| `node scripts/check-concepts.mjs` | **PASS** (`160/160` unique concepts) |
| `npm test` (Vitest) | **Test Files: `75 passed \| 2 skipped (77)`** · **Tests: `399 passed \| 11 skipped (410)`** — skipped locally: `tests/redis-concurrency.integration.test.ts` (`2` tests) and `tests/firestore-rules.emulator.test.ts` (`9` tests); both passed on CI [`53116248180`](https://github.com/varadaraju17/astrasai-website/actions/runs/53116248180) (`6068290`) |
| `backend/.venv/bin/pytest backend/tests/` | **46 passed, 1 warning** |
| `backend/.venv/bin/ruff check backend/` | **All checks passed** |
| `node scripts/shield/check-egress.mjs` | **PASS** (`17/17` guarded) |
| `diff -q shared/demo-prompt.json backend/app/services/demo_prompt.json` | **Byte-identical** |
| `npm run build` | **PASS** (`140/140` static pages) |

*Note: Local uncommitted 1A replay/reconciliation patch (`src/app/api/workflows/runs/route.ts`, `tests/release-blockers-phase1.test.ts`, `tests/workflow-run-recovery-integration.test.ts`) has NOT yet been pushed or run on GitHub Actions CI. Production `main` stays strictly on **`HOLD`**.*

---

## 5. Honest Scores & Remaining Conditions

| Dimension | Score | Deductions & Evidence Needed to Raise |
|---|---:|---|
| Product & UX | **7.5 / 10** | Full multi-role authenticated browser/a11y/PWA offline audit across newer v5.1/v6.0 pages not yet run on deployed candidate. |
| AI Quality | **7.5 / 10** | Strong deterministic RAG/citation/eval fixtures; held-out live free-tier benchmark (incl. native tool calling `#30` and billing receipt verification) still pending. |
| Agents & Workflows | **8.5 / 10** | Blockers 1A–1D and cron P0/P1 fixes verified locally with deterministic tests; live scheduled approval + Cloud Run staging deployment still pending. |
| Security & Privacy | **8.5 / 10** | Strong SSRF, egress (`17/17`), sandbox, RBAC, DPDP-aligned Wave A/B controls; legal/DPDP counsel review & full 5-role live staging matrix (`owner`/`admin`/`viewer`/`non-member`) still open. |
| Reliability & Ops | **7.0 / 10** | Fenced leases, deferred cursor, idempotency, reconciliation `503` verified locally; `astras-ai-staging` lacks `run.googleapis.com`, and live backup/restore + rollback drill are not yet rehearsed on deployed targets. |
| Architecture & Maintainability | **7.5 / 10** | Modular `cronDispatch.ts` / `reactMode.ts` / `RagMessageFooter.tsx`, but top 5 monoliths (`RagSandboxView.tsx` 1,512L, `UnifiedChatView.tsx` 1,111L, `engine.ts` 1,112L, `AgentWorkspace.tsx` 1,037L, `providerBudget.ts` 978L) remain large. |

---

## 6. Verdict & Operator Runbook to Unblock `main`

**Decision: `HOLD`** (do NOT merge `staging` → `main`).

Required remaining steps before promoting `staging` → `main`:
1. **Commit & push the 1A replay/reconciliation fix** to `origin/staging` and confirm GitHub Actions `CI` passes on the new candidate SHA.
2. **Rerun role & workflow lifecycle checks on the exact candidate Preview SHA** (`owner`, `admin`, `editor`, `viewer`, `non-member`) — `docs/v4.2/STAGING_EDITOR_RBAC_RESULT.json` (`2026-12-29`) is historical and predates `6068290`.
3. **Verify deployed `POST /api/contact` + inbox receipt** in the test inbox (direct SMTP check verified acceptance only).
4. **Verify shared FastAPI compatibility** (`astrasai-backend-00003-qsk`) against the exact candidate Preview.
5. **Run capped free-tier live smoke** (≤24 calls, `ALLOW_PAID_INFERENCE=false`) testing native tool calling (`#30`), Shield egress redaction, and SSE streaming; confirm zero billed usage privately in provider dashboards.
6. **Confirm exact Vercel Preview deployment & rollback references** (`fd839f1` Vercel rollback, `astrasai-backend-00003-qsk` Cloud Run rollback, `v3.0-beta-2debe41` rules tag).
7. **Legal/DPDP sign-off** on privacy policy, retention windows (`90d`/`120d`/`180d`), and Rule 7 notice templates.

*Accepted ₹0 staging topology decisions (2027-01-01): **#4 Option A** (managed restore deferred to V5.0; local SHA-256 script is synthetic evidence only; `astras-ai-staging` stays `billingEnabled: false`) and **#5 Option A** (shared stateless FastAPI `astrasai-backend-00003-qsk`; data/auth isolated on `astras-ai-staging`).*
