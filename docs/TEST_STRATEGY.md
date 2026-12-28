# Astras AI — Test Strategy

All automated CI tests run at **₹0 LLM cost** using deterministic engines, mocked provider boundaries, and local static checks.

## Test Pyramid & Exact Suite Inventory

| Layer                      | Command / Tool                                                                                      | Scope & Count                                                                                                                                                                                                                                                                                                                                                    | Cost |
| -------------------------- | --------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| Type, Lint & Format        | `npx tsc --noEmit`, `npm run lint`, `npm run format:check`, `cd backend && ruff check .`            | Strict TypeScript, ESLint 9 flat config, Prettier formatting, Ruff Python lint                                                                                                                                                                                                                                                                                   | ₹0   |
| SSOT Audit Check           | `node scripts/check-concepts.mjs`                                                                   | Validates `docs/concepts-160.json` (160 unique IDs `1..160`, valid statuses, exact `summary.counts`)                                                                                                                                                                                                                                                             | ₹0   |
| Web Unit & API Integration | `npm test` (Vitest `tests/*.test.ts`)                                                               | **31 test files** (29 standard CI suites covering security sprints, workspace RBAC/audit, gateway ₹0 lock, MCP `2026-07-28`, workflows/HITL, RAG 1–4, red-team, Model Lab, Sprint C wiring, plus 2 opt-in local/emulator suites)                                                                                                                                 | ₹0   |
| Backend Unit & Security    | `cd backend && pytest tests`                                                                        | **38 tests across 8 files** (`test_cache.py` 2, `test_demo_api.py` 13, `test_demo_reliability.py` 6, `test_doc_builders.py` 3, `test_file_parser.py` 3, `test_paid_lock.py` 1, `test_reference_hardening.py` 7, `test_voice_tts.py` 3)                                                                                                                           | ₹0   |
| Supply Chain               | `npm audit --omit=dev --audit-level=critical`                                                       | Checks production npm dependencies for critical advisories                                                                                                                                                                                                                                                                                                       | ₹0   |
| E2E Browser Smoke          | `npm run test:e2e` (Playwright Chromium, `tests/e2e/smoke.spec.ts` + `tests/e2e/workspace.spec.ts`) | **23 E2E tests** (12 in `smoke.spec.ts` + 11 in `workspace.spec.ts`) with external origins blocked (`route.abort('blockedbyclient')`): `<main>` count, auth redirects, Origin vs 401/403, `/demo-preview` CSP, `<iframe sandbox="allow-scripts">`, keyboard Escape, `/pricing` INR/USD, legal pages, workspace routes, dark-mode toggle, and MCP protocol checks | ₹0   |

## Vitest Suite Coverage (`tests/*.test.ts` — 31 Files)

- **Security & Hardening:** `sprint1-guardrails`, `sprint-a-security`, `sprint-b-hardening`, `sprint-b2-deltas`, `sprint-c-wiring`, `deep-audit-hardening`, `reference-hardening`, `authorization`, `accountIntegrity`, `system-settings`, `redis-command-reliability`, `ai-route-reliability`, `core`, `cache`, `previewDownload`.
- **Enterprise Phases 1–6 & RAG:** `phase1-workspace`, `phase2-platform`, `phase3-agentic`, `phase4-workflows`, `phase5-governance`, `phase6-model-lab`, `agent-core`, `rag-phase1`, `rag-phase2`, `rag-phase3-4`.
- **Product Studios & Channels:** `image-studio`, `marketing-studio`, `ops-upgrades`, `whatsapp-handlers`.
- **Opt-In Local Suites (2 files):** `firestore-rules.emulator.test.ts` and `redis-concurrency.integration.test.ts`.

## Opt-In Local Integration Suites (How to Run)

These suites intentionally skip via `describe.skipIf(...)` when their local dependencies are absent so standard `npm test` passes offline without false negatives:

1. **Firestore Rules & Concurrency Emulator (`tests/firestore-rules.emulator.test.ts` — 4 tests):**
   - Verifies owner reads, client write denial, anonymous/non-owner/suspended isolation, Phase 1 `orgs`/`workspaces`/`workspace_members`/`workspace_audit_logs` deny-all client access (`F-12`), and atomic `saveOwnedPreview` transaction capacity.
   - **Run locally** (requires Java + `firebase-tools@16.0.1`):
     ```sh
     npx firebase-tools@16.0.1 emulators:exec --only firestore --project demo-astras-v21 'npm test -- tests/firestore-rules.emulator.test.ts'
     ```
2. **Redis Concurrency & Reconciliation (`tests/redis-concurrency.integration.test.ts` — 2 tests):**
   - Verifies `reserveAiQuota` atomic Lua admission, single-refund idempotency, and lost-reply reconciliation against a real local Redis/Valkey TCP server.
   - **Run locally** (start `redis-server` or `valkey-server` on loopback port `<PORT>` and pass CLI path):
     ```sh
     ASTRAS_REDIS_TEST_PORT=6379 ASTRAS_REDIS_TEST_CLI=$(command -v redis-cli || command -v valkey-cli) npm test -- tests/redis-concurrency.integration.test.ts
     ```

## Critical Invariants Verified in CI

1. **Free-Only Enforcement (`F-01`):** Paid/unapproved models are rejected across gateway, all 14 legacy TS paths, and FastAPI `llm_providers.py` when `ALLOW_PAID_INFERENCE=false`.
2. **Tenant Isolation (`F-02`, `F-11`, `F-12`):** Cross-tenant workspace access, role escalation, peer-admin deletion, and cross-user workflow idempotency collisions are blocked.
3. **HITL & Audit Integrity (`F-03`, `F-11`):** Direct `approvalDecision` bypasses on `/run` fail; checkpoint resumes require `POST /api/approvals/[runId]/decision`; tampered SHA-256 audit entries fail verification.
4. **DAG & SSRF Safety (`F-09`):** Cycles fail Kahn topological validation before execution; MCP client enforces `pinnedAddressLookup` and 128 KB streaming caps; FastAPI reference fetcher validates public IPs.
5. **CSP & Sandbox Boundaries:** Playwright verifies `/demo-preview` CSP does not leak onto `/` and preview iframes keep `sandbox="allow-scripts"` without `allow-same-origin`.
