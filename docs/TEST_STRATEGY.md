# Astras AI — Test Strategy

| Layer                   | Tool                                                           | Scope                                                                                                                                  | Cost                |
| ----------------------- | -------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ------------------- |
| Static & Style          | `tsc --noEmit`, `eslint .`, `prettier --check`, `ruff check .` | Strict types, lint, formatting                                                                                                         | ₹0                  |
| Unit & Regression       | Vitest (`tests/*.test.ts`), pytest (`backend/tests/*.py`)      | RBAC, tenant isolation, audit hash chain, free-only lock, MCP JSON-RPC, DAG validation, retries, idempotency, red-team suite, MRR/nDCG | ₹0 (mocked/0-token) |
| Integration (Opt-in)    | Local Redis & Firestore emulator specs                         | Concurrency, atomic receipts, rules                                                                                                    | ₹0 (local)          |
| Security & Supply Chain | `npm audit --omit=dev --audit-level=critical`, `redTeam.ts`    | Dependencies, OWASP LLM probes                                                                                                         | ₹0                  |
| E2E Smoke               | Playwright Chromium (`tests/e2e/smoke.spec.ts`)                | CSP boundaries, auth redirects, origin checks, sandboxed preview, INR/USD toggle, keyboard focus                                       | ₹0                  |

## Critical Invariants Verified in CI

1. Free-tier exhaustion never triggers unauthorized paid inference.
2. Cross-tenant workspace access and role escalation are blocked server-side.
3. Tampered audit log entries fail SHA-256 chain verification.
4. Cycles and unbounded loops fail DAG validation before execution.
5. Prompt injection, secret patterns, and unapproved origins are rejected/flagged.
