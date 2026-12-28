# Astras AI — Known Limitations & Transparent Boundaries

This document records verified technical, hardware, and ₹0-tier boundaries on `staging` (`docs/concepts-160.json` tracks exact per-concept statuses across all 160 items).

## 1. ₹0 External Provider Quotas & No Commercial SLAs

- **Groq free tier:** `10 RPM / 100 RPD / 8K TPM / 200K TPD` per text model (`openai/gpt-oss-120b`, `openai/gpt-oss-20b`, `qwen/qwen3.8-27b`); `gpt-oss` models do not support parallel tool calls.
- **OpenRouter `:free`:** `20 RPM / 50 RPD` (`provider.data_collection: 'deny'` is enforced in requests, but availability depends on upstream free pools).
- **Cloudflare Workers AI:** `10,000 Neurons/day` hard cap; text responses omit token `usage`, so `execute.ts` records estimated character-based token counts.
- **Google Gemini free tier:** Per-project free limits; prompts may be used by Google to improve products (`trainsOnData: true`), so `isConfidential: true` and `workspace.quota.confidentialOnly` block Gemini free-tier routing.
- **Implication:** Free tiers are suited for demos, internal validation, and low-volume pilots — **not** high-volume commercial SLAs without dedicated paid provider quotas (`ALLOW_PAID_INFERENCE=true` explicitly required).

## 2. Hardware-Blocked Capabilities (`BLOCKED`)

The following capabilities require dedicated GPUs or isolated browser VMs outside the ₹0 serverless stack (Vercel + Cloud Run `512Mi` CPU + Firebase Spark):

- **LoRA Fine-Tuning:** No GPU training runner, adapter trainer, or weight checkpoint storage.
- **Model Distillation:** No teacher-student GPU training pipeline.
- **Computer Use:** No isolated remote browser/desktop VM sandbox.
- **Real `vLLM` / GPU Serving:** No live CUDA/vLLM cluster, continuous batching engine, or real-time GPU KV-cache telemetry.

## 3. Lab Calculators & Educational Simulations (`LAB` / `SIM`)

- `/workspace/model-lab` tokenizer preview is **approximate** (`src/lib/modelLab/calculators.ts`), not an exact vendor BPE tokenizer.
- `vLLM` continuous batching and `PagedAttention` views in `/workspace/model-lab` are explicitly labeled **educational simulations** (`SIM`), not live GPU telemetry.
- `docker-compose.local.yml` provides optional local `ollama` / `postgres` / monitoring lab profiles only and is not connected to cloud production inference.

## 4. Local Integration Test Skips

- `tests/redis-concurrency.integration.test.ts` (2 tests) skips when `ASTRAS_REDIS_TEST_PORT` / `ASTRAS_REDIS_TEST_CLI` (`redis-server` or `valkey-server`) are absent locally.
- `tests/firestore-rules.emulator.test.ts` (4 tests) skips when `FIRESTORE_EMULATOR_HOST` (`127.0.0.1:<port>`) and Firebase CLI emulator are unavailable.

## 5. Functional, UX & Data-Model Gaps

- **Workflow Nodes (`src/lib/workflows/engine.ts`):** `http_request` is blocked until per-workspace origin allowlists exist; `notification` outputs drafts only; `loop` runs bounded template iterations without dynamic subgraph branching; `conditional` evaluates conditions linearly without edge-skipping branches. (`WorkflowStudioView.tsx` supports interactive React Flow canvas editing via `onNodesChange`, `onEdgesChange`, and `onConnect`.)
- **Evaluations:** Deterministic RAG metrics and 7-probe security checks run live, while **LLM-as-a-judge**, pairwise judge scoring, trajectory evals, and saved golden datasets in Studio remain `PLANNED`.
- **Workspace vs RAG Tenancy:** Legacy `rag_workspaces` collections are not yet unified under Phase 1 enterprise `workspaces`.
- **Dark Mode:** Public marketing pages retain the canonical Aurora Porcelain light theme, while `/workspace/**` supports an opt-in dark-mode toggle via `[data-theme='dark']` CSS tokens in `WorkspaceShell.tsx` and `src/styles/globals.css` (global `dark_mode` flag defaults to `false`).
- **Orphaned Helpers:** `docVersioning.ts` and parts of `observability/metrics.ts` have limited/pending UI wiring.

## 6. Security, Hosting & Supply-Chain Trade-Offs

- **CSP `'unsafe-inline'` (F-22):** `next.config.mjs` allows `'unsafe-inline'` in `script-src` and `style-src` to preserve static/CDN caching without per-request nonce middleware.
- **Cloud Run Ingress (F-25):** `--allow-unauthenticated` exposes the Cloud Run URL publicly; endpoint security relies on constant-time `X-Internal-Secret` (`FASTAPI_SHARED_SECRET`) rather than GCP IAM invoker auth.
- **Single-Region Free Hosting:** Vercel, Cloud Run (`min-instances 0`), and Firebase Spark run single-region; multi-region active-active failover and automated managed Firestore backups require paid tiers.
- **`main` Branch Dependabot Backlog:** `staging` reports `0` `npm audit` vulnerabilities, while `main` carried `103` Dependabot alerts on older lockfiles prior to an authorized `staging` → `main` merge.
- **Live Staging Acceptance:** Final end-to-end checks with live Firebase Auth, Upstash Redis, QStash, Cloud Run TLS, and Gmail SMTP remain gated until staging credentials are verified.
