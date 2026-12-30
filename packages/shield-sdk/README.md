# `@astrasai/shield` (Local Private SDK)

> **Status:** Extracted local workspace package (`"private": true`). **Not published to npm or PyPI.**  
> **Positioning:** DPDP-aligned privacy engineering and AI data protection — **not** statutory certification or a DPBI-registered Consent Manager.

## Why Local-First?
Keeping detection and redaction inside your own Node.js/Next.js/FastAPI runtime guarantees:
- **0 external LLM tokens** and **0 runtime dependencies**
- **0 network egress** of raw personal data during scanning
- Deterministic Indian identifier validation (Aadhaar Verhoeff, GSTIN Mod-36, PAN, NPCI UPI PSP handles, Luhn cards, Indic Unicode digit normalization with lossless UTF-16 offset mapping)
- Streaming SSE tail holdback (`64` chars) to catch tokens split across chunks

## Quick Start (Vitest / Bundler / TypeScript Runtime)
```bash
npx vitest run tests/shield/sdk-package.test.ts
```
*(In external apps without a TS bundler, compile `packages/shield-sdk/src` with `tsc` or bundle with `esbuild`/`tsup`/`vite`.)*

## Included Files
- `src/index.ts` — Framework-independent ESM entrypoint (zero React/Next.js/Firebase/Redis imports)
- `openapi.yaml` — OpenAPI 3.1 spec for the governance API (`/api/shield/consent`, `/api/shield/rights`, `/api/shield/incidents`)
- `examples/node-example.mjs` — Basic redaction & streaming holdback example
- `examples/nextjs-route-example.ts` — Next.js App Router egress wrapper example
- `examples/fastapi_example.py` — FastAPI Python parity wrapper example

## Client-Controlled Deployment Runbook
1. Vendor or mount `src/lib/shield` + `packages/shield-sdk/src/index.ts` directly into your service (no hosted Astras endpoint required for detection/redaction).
2. For outbound AI calls, wrap prompts with `shield.redact({ text, blockHighRiskSecrets: true, mode: 'typed' })` before calling any LLM SDK.
3. For streaming SSE responses, feed chunks through `createStreamingShieldGuard({ profile: 'india-strict' })` and call `.flush()` on close/cancel.
4. For DPDP governance endpoints, run Firestore in default-deny mode (`firestore.rules`) with Admin SDK only and complete independent legal review before public compliance statements.
