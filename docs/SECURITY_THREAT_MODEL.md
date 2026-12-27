# Astras AI — Security Threat Model (OWASP LLM Top 10)

> Guardrails reduce risk in layers — passing automated checks does **not** guarantee immunity against novel adversarial inputs.

```mermaid
flowchart LR
  U["Untrusted User / Web / MCP / WhatsApp"] --> B1["Boundary 1: Origin + Rate Limit + Size Cap"]
  B1 --> B2["Boundary 2: Auth + Workspace RBAC + Free-Only Lock"]
  B2 --> B3["Boundary 3: PII Redaction + Injection Scan + XML Delimiters"]
  B3 --> M["Free-Tier LLM / 0-Token Deterministic Tools"]
  M --> B4["Boundary 4: Zod Schema + HTML Sanitizer + Citation Verifier + sandbox iframe"]
```

## Implemented Controls on `staging` (Sprint A / B / B2)

### Cost, Privacy & Env Boundaries (F-01 – F-08)

- **Strict ₹0 Lock (F-01):** `ALLOW_PAID_INFERENCE=false` and `isApprovedFreeModel()` are enforced in the gateway (`src/lib/ai/gateway/execute.ts`), all 14 legacy TS AI paths, and FastAPI (`backend/app/services/llm_providers.py` via `is_approved_free_model()`).
- **Tenant-Scoped Workflow Idempotency (F-02):** `src/lib/workflows/engine.ts` keys receipts by `userId`, `workspaceId`, and `idempotencyKey`, binds them to a canonical SHA-256 payload hash (`409` on mismatch), acquires an atomic Redis `SET NX` lock, and fails closed in production (`src/lib/security/persistentState.ts`).
- **Server-Enforced HITL Checkpoints (F-03):** Direct `approvalDecision` fields on `/api/orchestrator/run` and `/api/workflows/run` are rejected. Pending runs persist checkpoints in `persistentState.ts` with TTL and single-use consumption; resumption requires `POST /api/approvals/[runId]/decision` with reviewer rank validation (`isRoleAtLeast`).
- **Telemetry RBAC & Cost Integrity (F-04 / F-05):** `GET /api/observability/snapshot` requires `admin` role (`requireActiveUser(req, 'admin')`); regular workspace members use tenant-scoped `GET /api/workspaces/[workspaceId]/metrics`. `resolveActualCostUsd()` returns `0` only when `isFreeOnlyMode()` is true, else `null` (`costStatus: 'unknown'`).
- **Env Validation Isolation (F-06):** `src/lib/env.ts` parses environment variables field-by-field so one malformed value never clears valid secrets or Redis URLs.
- **Confidential Data Routing & PII Scrubbing (F-07):** OpenRouter requests include `provider: { data_collection: 'deny' }`; `isConfidential` and `workspace.quota.confidentialOnly` block `trainsOnData: true` free tiers (e.g., Gemini free tier). `redactPiiText()` masks PII and secrets in agent instructions and workflow prompts.
- **Per-Model Quotas & Kill Switches (F-08):** `src/lib/security/providerBudget.ts` awaits Redis cooldown/token writes, isolates per-model TPD/RPD/RPM counters, uses an atomic Redis Lua TPM reservation (`RESERVE_TPM_LUA`), estimates Cloudflare text tokens when `usage` is omitted, and enforces `AI_GLOBAL_KILL_SWITCH` and `AI_DISABLED_PROVIDERS`.

### MCP, Rate Limits, RBAC & SSRF (F-09 – F-13, F-19)

- **MCP Client Streaming & Server Protocol (F-09 / F-13):** `src/lib/agent/mcp/client.ts` uses `node:https` with `pinnedAddressLookup`, aborts responses above 128 KB during streaming, and validates `Content-Type` and JSON-RPC envelopes. `/api/mcp` supports `202` notifications, JSON-RPC batches, prompt arg interpolation, and protocol version negotiation.
- **Fail-Closed Rate Limits & Atomic Workspace RBAC (F-10 / F-11 / F-12 / F-19):** `/api/mcp` (`failClosed: true`), `/api/evals/run`, and workspace mutation routes enforce rate limits. Member CRUD, `maxMembers`, Firebase Auth member verification (`F-19`), `ROLE_RANK` delete checks, and SHA-256 audit-chain appends execute transactionally in Firestore (`src/lib/workspace/store.ts`), with cursor pagination and emulator rules tests (`tests/firestore-rules.emulator.test.ts`).
- **SSRF & Reference Hardening:** `src/lib/demo/urlSafety.ts` and FastAPI reference fetching validate public IPv4/IPv6 DNS records and connect to vetted IPs with preserved TLS SNI.

## OWASP LLM Top 10 Control Summary

- **LLM01 Prompt Injection:** `piiGuard.ts`, `policyGuard.ts`, `<evidence untrusted="true">` XML wrappers, RAG chunk `quarantined` flag.
- **LLM02 Sensitive Info Disclosure:** Pre-LLM `redactPiiText()`, `confidential_blocked` gate, OpenRouter `data_collection: 'deny'`, log scrubbing.
- **LLM03 Supply Chain:** Minimal deps, `npm audit` CI gate, HTTPS-only allowlisted remote MCP client (`client.ts`).
- **LLM04 Data Poisoning:** Ingest-time injection scan marks suspicious chunks `quarantined`.
- **LLM05 Improper Output Handling:** Zod schemas, `htmlSanitizer.ts`, `<iframe sandbox="allow-scripts">` (never `allow-same-origin`).
- **LLM06 Excessive Agency:** Least-privilege `allowedTools`, `maxSteps <= 4`, `tokenBudget`, `maxIterations <= 5`, server-verified HITL approvals.
- **LLM07 System Prompt Leakage:** Untrusted context separation; zero secrets in prompts.
- **LLM08 Vector/Embedding Weaknesses:** `workspaceId` + `aclTag` filters, L2 norm validation, ownership checks.
- **LLM09 Misinformation:** Deterministic `citationVerifier.ts` checking source IDs, dates, numbers, and currencies.
- **LLM10 Unbounded Consumption:** `ALLOW_PAID_INFERENCE=false` default, per-model RPD/TPD/RPM/TPM budgets, fail-closed Redis limits, kill switches.

## CSP `'unsafe-inline'` Trade-Off (F-22)

`next.config.mjs` sets `script-src` and `style-src` with `'unsafe-inline'` (`baseScriptSrc` and `defaultCsp`).

- **Why:** Next.js App Router emits inline hydration/bootstrap scripts and Tailwind/CSS-in-JS styles. Per-request nonces require dynamic middleware on every page, breaking static/CDN caching on the ₹0 Vercel tier.
- **Compensating Controls:** Strict `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, `frame-ancestors 'self'` (relaxed only on embeddable `/widget/*`), route-scoped `demoPreviewCsp` isolating Tailwind CDN & Google Fonts to `/demo-preview` and `/dashboard`, and `<iframe sandbox="allow-scripts">` without `allow-same-origin` for generated HTML previews.
- **Future Hardening:** Migrate to nonce-based CSP via Next.js middleware if moving off static page caching.

## Cloud Run `--allow-unauthenticated` & `X-Internal-Secret` Boundary (F-25)

`.github/workflows/deploy-backend.yml` deploys FastAPI (`astrasai-backend`) with `--allow-unauthenticated` so Next.js serverless routes on Vercel can call it over HTTPS without managing GCP IAM OIDC token exchange on the ₹0 tier.

- **Boundary Control:** Mutating and internal routes depend on `verify_internal_secret()` (`backend/app/core/security.py`), which checks `X-Internal-Secret` against `FASTAPI_SHARED_SECRET` using constant-time `hmac.compare_digest` and fails closed with `503` if unset outside explicit dev mode (`401` on mismatch).
- **Resource & Abuse Caps:** Cloud Run is bounded to `--min-instances 0`, `--max-instances 5`, `--concurrency 64`, `--timeout 60`, and `--memory 512Mi`.
- **Residual Risk:** Public ingress allows unauthenticated traffic to reach `/health` or trigger `401` cold starts against the free-tier instance cap; paid GCP tiers would allow private VPC/IAM-only ingress or Cloud Armor WAF.
