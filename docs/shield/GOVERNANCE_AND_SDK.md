# Astras AI Shield — Wave B Governance & SDK (Stages S4–S7)

> **Branch:** `staging` · **Spend:** ₹0 (`ALLOW_PAID_INFERENCE=false`, 0 new dependencies)  
> **Positioning:** DPDP-aligned privacy engineering tooling — **not** statutory certification or a DPBI-registered Consent Manager.

## Stage S4 — Consent & Purpose Registry
- Collections (default-deny in `firestore.rules`, Admin SDK only):
  - `privacy_policies` (versioned notices)
  - `privacy_purposes` (lawful basis, retention window, legal hold eligibility)
  - `privacy_consents` (current revisioned state per `{workspaceId}__{subjectUid}__{purposeKey}`)
  - `privacy_consent_events` (append-only `grant`/`withdraw` ledger)
  - `privacy_processor_registry` (honest free-tier/existing-infra processor inventory)
- Store: `src/lib/shield/governance/consentStore.ts`
- API: `GET/POST /api/shield/consent` (Origin check, rate limit, strict Zod schema, `Cache-Control: no-store`).

## Stage S5 — DPDP Rule 14 Rights & Verified Erasure Coordinator
- Collection: `privacy_rights_requests` (idempotent by `workspaceId + subjectUid + idempotencyKey`).
- Store: `src/lib/shield/governance/erasureCoordinator.ts`
- Per-target outcomes: `completed` | `pending` | `legal_hold_exception` | `unavailable` | `failed`.
- Respects Rule 8 legal holds (never claims blind deletion when a hold applies) and leaves unrelated workspaces untouched.
- API: `GET/POST/PATCH /api/shield/rights` (`PATCH` execution strictly admin-gated).

## Stage S6 — Privacy Audit Chain & Rule 7 (72-Hour) Incident Workflow
- Collections: `privacy_audit_events` (SHA-256 hash chain matching `workspace_audit_logs`, automatic Shield PII scrubbing before hashing) and `privacy_incidents`.
- Modules: `src/lib/shield/governance/auditChain.ts`, `src/lib/shield/governance/incidentWorkflow.ts`.
- Computes exact `+72h` Rule 7 detailed report deadline, overdue state, human-approval-gated draft notices (never auto-sent), and `[SYNTHETIC DRILL]` labeling.
- API: `GET/POST/PATCH /api/shield/incidents` (strictly admin-gated).
- UI: `/workspace/shield/governance` (auth-gated — zero guest 401 console spam).

## Stage S7 — Standalone `@astrasai/shield` Private SDK
- Directory: `packages/shield-sdk/` (`"private": true`, zero runtime/peer deps, zero Next.js/React/Firebase imports).
- Includes `openapi.yaml` (OpenAPI 3.1) and runnable Node, Next.js App Router, and FastAPI examples.
- **Not published to npm or PyPI** pending explicit operator approval.

## Operational Caveats
- New `firestore.rules` default-deny entries have **not** been deployed to production or staging yet — run Firestore emulator/staging isolation verification first.
- Have qualified Indian legal counsel review notice text, retention periods, legal hold policies, and Rule 7 notification templates before making external compliance representations.
