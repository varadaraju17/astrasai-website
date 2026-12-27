# Astras AI — Disaster Recovery & Backup Guide

## Recovery Targets (Free-Tier Realistic)

- **Code & Infrastructure Config:** RPO ≈ 0 (GitHub repository + CI workflows).
- **Firestore Data (`users`, `workspaces`, `rag_*`, `workspace_audit_logs`):** Export periodic JSON snapshots via authorized Firebase Admin/GCP tooling (automated daily managed backups require Blaze billing — do **not** enable without approval).
- **Redis (`Upstash`):** Ephemeral state only (rate limits, cooldowns, caches, short-TTL idempotency receipts). Loss triggers safe fail-closed behavior in production until restored.

## Failure Scenarios & Response

| Scenario                             | System Behavior                                                                                                                                            | Recovery Step                                                                            |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Free-tier LLM exhaustion / 429 storm | Circuit breaker trips model cooldown; falls back across eligible free providers; returns `503` + `Retry-After` if all exhausted (never bills paid models). | Monitor `/workspace/observability`; adjust soft/hard caps or pause feature via `/admin`. |
| Upstash Redis outage                 | Rate limiter / budget reservation fails closed (`503`).                                                                                                    | Restore Redis service / verify env vars; no data corruption risk.                        |
| Cloud Run FastAPI outage             | Next.js `/api/health` reports degraded backend; core web & `/api/gateway` remain online.                                                                   | Roll back Cloud Run revision.                                                            |
| Tampered audit chain detected        | `/api/workspaces/[id]/audit` returns `integrity.valid: false` with `brokenAtSeq`.                                                                          | Freeze workspace changes, preserve logs, investigate actor/admin history.                |
| Multi-region failover (conceptual)   | Current free tier is **single-region**.                                                                                                                    | Documented as `SIM`/roadmap; multi-region active-active requires paid cloud tiers.       |
