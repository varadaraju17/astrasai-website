# Astras AI — Operations Guide

Complement to [OPERATIONS.md](file:///Users/varadaraju/Projects/Astras%20Ai/docs/OPERATIONS.md).

## Daily / Weekly Checks

1. Inspect `/workspace/observability` (Admin-only) for free-tier utilization (`>= 80%` soft warning, `>= 92%` hard stop).
2. Verify `freeOnlyMode` remains `true` (`ALLOW_PAID_INFERENCE=false`) and `costStatus` is `'confirmed_free'`.
3. Confirm `storageMode` is `'redis'` (and `distributedRedisConfigured: true`) in staging/production — treat `'redis-degraded'` or `'local-fallback'` as an incident.
4. Review `/admin` logs and workspace audit chain integrity (`GET /api/workspaces/[workspaceId]/audit`).
5. Run `npm test` and `node scripts/check-concepts.mjs` to validate deterministic RAG evals, OWASP red-team probes, and concept tracking at 0 LLM tokens.

## Kill-Switch Runbook

Emergency AI shutoffs live in `src/lib/security/providerBudget.ts` and take effect on deploy/restart after updating runtime environment variables:

- **Global AI Kill Switch (`AI_GLOBAL_KILL_SWITCH=true`):** Immediately blocks all gateway and provider reservations (`isGlobalAiKillSwitchActive()` returns `true`), returning `503` maintenance (`retryAfter: 300`) without touching external LLM APIs.
- **Per-Provider Kill Switch (`AI_DISABLED_PROVIDERS`):** Comma-separated list of provider IDs (`gemini`, `groq`, `openrouter`, `cloudflare`) — e.g. `AI_DISABLED_PROVIDERS=gemini,openrouter`. Disables only listed providers (`killSwitched: true`) while allowing remaining healthy free tiers to serve traffic.
- **UI & Route Feature Flags (`DEFAULT_FEATURE_FLAGS`):** Controlled via `/admin` (`src/lib/system/settings.ts`): `workspace_os`, `playground`, `agent_studio`, `workflow_studio`, `mcp_hub`, `eval_studio`, `model_lab`, `security_lab`, `observability`, `dark_mode`. Platform Admins can test flagged routes before enabling globally.

## Provider Budget Thresholds (`80%` Soft / `92%` Hard)

Defaults in `src/lib/security/providerBudget.ts` (`SOFT_LIMIT_PCT = 80`, `HARD_LIMIT_PCT = 92`, overridable via `PROVIDER_SOFT_LIMIT_PCT` / `PROVIDER_HARD_LIMIT_PCT`):

- **`>= 80%` (Soft Threshold):** Sets `softLimited: true` in `getProviderBudgetSnapshot()`, highlights warning state in `/workspace/observability` and `/admin`, and emits throttled Sentry/console alerts.
- **`>= 92%` (Hard Threshold):** Sets `autoMaintenance: true` and stops admitting new requests for that provider/model (`reserveModelCall`). Traffic automatically falls over to other eligible free models; if all configured providers hit `>= 92%`, `checkAutoMaintenance()` returns `503` + `Retry-After` until UTC midnight reset. **Never** falls back to paid inference when `ALLOW_PAID_INFERENCE=false`.

## Honest `storageMode` Semantics

`getProviderBudgetSnapshot()` reports one of three explicit states per environment:

| `storageMode` | Meaning | Production Behavior |
| --- | --- | --- |
| `'redis'` | `UPSTASH_REDIS_REST_URL` & `UPSTASH_REDIS_REST_TOKEN` are valid and recent Redis calls succeeded (`lastRedisSuccessMs >= lastRedisFailureMs`). | Distributed quotas, cooldowns, idempotency, and HITL checkpoints active. |
| `'redis-degraded'` | Redis is configured, but a Redis HTTP/network error occurred more recently than a success within the last 5 minutes (`300_000 ms`). | Critical quotas, TPM reservations, `/api/mcp`, idempotency, and checkpoints **fail closed**. |
| `'local-fallback'` | Redis env vars are unset or placeholder values. | Expected only in local dev; production/preview deployments **fail closed** on critical paths. |

## Observability Access Model (Admin vs Workspace-Scoped)

- **Platform Snapshot (`GET /api/observability/snapshot`):** Strictly Admin-only (`requireActiveUser(req, 'admin')`). Exposes global `budgets`, `models`, `storageMode`, `freeOnlyMode`, `killSwitchActive`, `actualCostUsd` (`0` when free-only, `null` when paid enabled), `costStatus`, and `qstashConfigured`.
- **Workspace Metrics (`GET /api/workspaces/[workspaceId]/metrics`):** Accessible to authenticated workspace members with `members:read` permission (`hasWorkspacePermission`). Returns only tenant-scoped capacity/posture (`workspaceId`, `role`, `memberCount`, `maxMembers`, `confidentialOnly`, `updatedAt`) with zero cross-tenant or infrastructure leakage.

## Routine Health & Telemetry Verification

- **Public Uptime Probe:** `GET /api/health` (rate-limited, `no-store`) returns `{ status: 'ok', backend: 'ok', aiMaintenance: false }` when Next.js and Cloud Run `/health` respond within `4s`.
- **Admin Snapshot Check:** Authenticated Admin calls `GET /api/observability/snapshot` and confirms `freeOnlyMode: true`, `killSwitchActive: false`, `actualCostUsd: 0`, and `budgets[*].storageMode === 'redis'`.
- **Workspace Audit Check:** Workspace Owner/Admin calls `GET /api/workspaces/[workspaceId]/audit` and verifies `integrity.valid === true`.

## Troubleshooting Matrix

| Symptom | Likely Cause | Operator Action |
| --- | --- | --- |
| `503` AI under maintenance | All free providers `>= 92%` RPD/TPD or `AI_GLOBAL_KILL_SWITCH=true` | Check `/workspace/observability` for `autoMaintenance` / `killSwitched`; wait for UTC midnight or clear kill switch. |
| `storageMode: 'redis-degraded'` | Upstash outage, expired token, or `1500 ms` timeout | Verify Upstash status and `UPSTASH_REDIS_REST_URL` / `TOKEN`; expect fail-closed `503`s until recovered. |
| `409` on `/api/workflows/run` | Reused `idempotencyKey` with different workflow/input payload | Generate a fresh `idempotencyKey` when inputs change, or replay identical payload. |
| `403` `confidential_blocked` | `isConfidential: true` or workspace `confidentialOnly` hit training-eligible tier | Route to `cloudflare` / `openrouter` (`data_collection: 'deny'`) or verify provider config. |
| `/api/health` `backend: 'degraded'` | Cloud Run FastAPI cold-start timeout (`>4s`) or service error | Probe FastAPI `/health` directly; check Cloud Run logs and `FASTAPI_URL` / `FASTAPI_SHARED_SECRET`. |
| Audit `integrity.valid: false` | Tampered, deleted, or out-of-order `workspace_audit_logs` entry | Inspect `brokenAtSeq` via `/api/workspaces/[id]/audit`, freeze workspace mutations, review Admin logs. |
