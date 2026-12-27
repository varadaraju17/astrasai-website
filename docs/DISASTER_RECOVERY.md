# Astras AI — Disaster Recovery & Backup Guide

## Recovery Targets (Best-Effort ₹0 Tier)

All recovery targets below are **best-effort on the ₹0 serverless tier** with single-region hosting and **no paid commercial SLA guarantees**:

- **Code & CI/CD Config (GitHub):** RPO ≈ 0 (Git history + GitHub Actions workflows); RTO ≈ minutes (re-deploy or promote previous build).
- **Firestore Data (`users`, `saved_previews`, `orgs`, `workspaces`, `workspace_members`, `workspace_audit_logs`, `rag_*`):** RPO = time since last manual export. Automated daily managed Firestore backups require Blaze billing — do **not** enable without explicit approval.
- **Upstash Redis:** Ephemeral operational state only (rate limits, provider cooldowns, RPM/TPM buckets, 24h workflow idempotency receipts `wf:idem:*`, 1h HITL checkpoints `wf:ckpt:*`). Loss requires no data restore; production/preview routes fail closed until Redis recovers.

## Manual Firestore Backup & Restore (Free CLI Procedure)

Perform exports and restores only with an authorized GCP/Firebase operator account against the target project (`<GCP_PROJECT_ID>`):

1. **Export Snapshot (Pre-Release or Periodic):**
   ```sh
   gcloud firestore export gs://<BACKUP_BUCKET>/firestore-$(date -u +%Y%m%dT%H%M%SZ) \
     --project=<GCP_PROJECT_ID> \
     --collection-ids=users,saved_previews,orgs,workspaces,workspace_members,workspace_audit_logs
   ```
   *(Verify free-tier GCS storage bounds or clean up expired snapshots after retention review.)*
2. **Restore Snapshot (Emergency Only):**
   - Pause mutating traffic first if needed (set `AI_GLOBAL_KILL_SWITCH=true` / maintenance flags in `/admin`).
   - Run targeted collection import from the verified snapshot prefix:
     ```sh
     gcloud firestore import gs://<BACKUP_BUCKET>/<SNAPSHOT_FOLDER> \
       --project=<GCP_PROJECT_ID> \
       --collection-ids=users,saved_previews,orgs,workspaces,workspace_members,workspace_audit_logs
     ```
   - Re-verify `firestore.rules` and `firestore.indexes.json` match the target commit SHA (`firebase-tools@16.0.1 deploy --only firestore:rules,firestore:indexes --non-interactive`).
   - Verify audit chain integrity on active workspaces (`GET /api/workspaces/[workspaceId]/audit`).

## Redis Outage Behavior (Fail-Closed Semantics)

In production and Vercel preview (`isProductionLike()`), `src/lib/security/persistentState.ts`, `rateLimit.ts`, and `providerBudget.ts` **fail closed** when Upstash Redis is unreachable or misconfigured:

- **Quotas & Rate Limits:** `reserveAiQuota`, `reserveModelCall`, `/api/mcp`, `/api/evals/run`, and `POST /api/approvals/[runId]/decision` reject new requests (`429`/`503` `unavailable`) instead of falling back to uncoordinated per-instance counters.
- **Workflow Idempotency & Locks:** `wf:idem:*` reads/writes and atomic `SET NX` locks fail closed (`503`) so duplicate executions or cross-instance races cannot occur.
- **HITL Approval Checkpoints:** `wf:ckpt:*` creation and consumption fail closed (`503`), preventing unverified approval bypasses.
- **Observability:** `getProviderBudgetSnapshot()` surfaces `storageMode: 'redis-degraded'` (when configured but failing) or `'local-fallback'` (when unconfigured).

## Cloud Run Revision Rollback (`astrasai-backend`)

1. List recent revisions and current traffic split:
   ```sh
   gcloud run revisions list --service=astrasai-backend --region=<CLOUD_RUN_REGION> --project=<GCP_PROJECT_ID>
   ```
2. Route 100% traffic back to the recorded known-good prior revision:
   ```sh
   gcloud run services update-traffic astrasai-backend \
     --to-revisions=<PRIOR_REVISION>=100 \
     --region=<CLOUD_RUN_REGION> \
     --project=<GCP_PROJECT_ID>
   ```
3. Verify `GET <FASTAPI_URL>/health` returns `200` and confirm Next.js `/api/health` reports `backend: 'ok'` with compatible `X-Internal-Secret` (`FASTAPI_SHARED_SECRET`).

## Vercel Preview / Production Rollback

1. In the **Vercel Dashboard** (`Deployments`), locate the recorded previous healthy deployment ID and click **Promote to Production** (or redeploy the prior verified commit on `staging` for preview).
2. Keep the Next.js web tier and Cloud Run FastAPI revision compatible as a pair so delegated generation headers and `X-Internal-Secret` contracts align.
3. Re-test `/api/health`, `/api/auth/session`, `/api/gateway/models`, and `/admin` immediately after promotion.

## Failure Scenarios & Response Matrix

| Scenario | System Behavior | Recovery Action |
| --- | --- | --- |
| Free-tier LLM exhaustion / 429 storm | Cooldown trips (`10–600s`); falls over across eligible free tiers; returns `503` + `Retry-After` if all `>= 92%`. | Monitor `/workspace/observability`; toggle `AI_DISABLED_PROVIDERS` if one provider is degraded. |
| Upstash Redis outage | `storageMode` becomes `'redis-degraded'`; quotas, idempotency, and HITL checkpoints fail closed (`503`). | Restore Upstash connectivity / rotate REST token; no persistent data corruption occurs. |
| Cloud Run FastAPI outage | Next.js `/api/health` reports `backend: 'degraded'` (`503`); core web & `/api/gateway` remain online. | Shift traffic to prior Cloud Run revision (`gcloud run services update-traffic`). |
| Bad Next.js deployment | Broken UI/API routes on Vercel preview or production. | Promote previous Vercel deployment; verify paired Cloud Run compatibility. |
| Tampered audit chain detected | `GET /api/workspaces/[id]/audit` returns `integrity.valid: false` with `brokenAtSeq`. | Freeze workspace changes, preserve Firestore snapshot, investigate actor history. |
| Multi-region failover | Current ₹0 hosting is **single-region** only. | Out of scope for ₹0 tier; active-active multi-region requires paid cloud tiers. |
