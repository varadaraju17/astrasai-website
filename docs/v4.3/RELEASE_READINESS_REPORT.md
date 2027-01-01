# Astras AI — Release Readiness Report (Phases 0–3 Local Pass)

> **Date:** 2027-01-01 · **Branch:** `staging` (uncommitted local candidate on top of `eb3a08f`)  
> **Decision:** **`HOLD` for `main` Production Merge** · **Local Engineering Gates:** **PASS (`₹0` spend, `ALLOW_PAID_INFERENCE=false`)**

---

## 1. Pinned Baseline Evidence

| Artifact | Value |
|---|---|
| Local `HEAD` / `origin/staging` | `eb3a08ff7a5e77fd6ea0349623c3546b11886009` |
| `origin/main` | `fd839f1861a64455fd1361c13a3227ed09bbade4` (`90` commits behind `staging`) |
| GitHub Actions `CI` (`eb3a08f`) | [`53112672636`](https://github.com/varadaraju17/astrasai-website/actions/runs/53112672636) — **success** (`Next.js Web`, `FastAPI Backend`, `Integration (Redis & Firestore Emulator)`) |
| Cloud Run (`astras-ai-main`) | `astrasai-backend` — `astrasai-backend-00003-qsk` (`100%` traffic) |
| Cloud Run (`astras-ai-staging`) | **Unavailable:** `run.googleapis.com` is not enabled on `astras-ai-staging` |
| Vercel CLI / Preview deployment ID | `vercel` CLI not installed locally; exact Preview URL not pinned in this offline pass |
| Firestore composite indexes | **7/7 `READY`** on both `astras-ai-staging` and `astras-ai-main` |

---

## 2. Blocker Disposition Table

| ID | Sev | Finding | Status | Changed Paths | Acceptance Test & Outcome |
|---|---|---|---|---|---|
| **1A** | **P0** | `POST /api/workflows/runs` claimed `status: 'running'` without executing or enqueuing; no `idempotencyKey`; cancel allowed only from `running`/`awaiting_approval` | **FIXED (local)** | `src/lib/v4/workflowStore.ts`, `src/app/api/workflows/runs/route.ts` | `tests/release-blockers-phase1.test.ts` (1A) + `tests/v4.2-p2-workflow-runs.test.ts`: two-node fixture executes to `completed`, duplicate `idempotencyKey` returns existing run (`200`, 1 execution), `cancelled` stays terminal, `queued` status added |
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
| `npm test` (Vitest) | **74 passed | 2 skipped (76 files)**, **397 passed | 11 skipped (408 tests)** — skipped locally: `tests/firestore-rules.emulator.test.ts` (9) and `tests/redis-concurrency.integration.test.ts` (2), both green on CI `53112672636` |
| `backend/.venv/bin/pytest backend/tests/` | **46 passed, 1 warning** |
| `backend/.venv/bin/ruff check backend/` | **All checks passed** |
| `node scripts/shield/check-egress.mjs` | **PASS** (`17/17` guarded) |
| `diff -q shared/demo-prompt.json backend/app/services/demo_prompt.json` | **Byte-identical** |
| `npm run build` | **PASS** (`140/140` static pages) |

*Note: Local uncommitted changes have NOT been pushed or run on GitHub Actions CI yet.*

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

Required steps once authorized:
1. **Commit & push** these uncommitted Phase 1–2 fixes to `origin/staging` and confirm GitHub Actions `CI` passes on the new SHA.
2. **Pin Preview URL & backend revision** (install/inspect Vercel preview metadata; decide whether to enable `run.googleapis.com` on `astras-ai-staging` or document explicit frontend-only staging parity).
3. **Run 5-role live staging acceptance** (`owner`, `admin`, `editor`, `viewer`, `non-member`) via `node scripts/staging-smoke.mjs` + negative RBAC/RAG-ACL/approval/cancel checks.
4. **Run capped free-tier live smoke** (≤24 calls, `ALLOW_PAID_INFERENCE=false`) testing native tool calling, Shield egress redaction, and SSE streaming; confirm zero billed usage privately in provider dashboards.
5. **Rehearse Gmail test send + isolated backup/restore + rollback** (`fd839f1` Vercel rollback, `astrasai-backend-00003-qsk` Cloud Run rollback, `v3.0-beta-2debe41` rules tag).
6. **Legal/DPDP sign-off** on privacy policy, retention windows (`90d`/`120d`/`180d`), and Rule 7 notice templates.
