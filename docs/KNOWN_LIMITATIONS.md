# Astras AI — Known Limitations & Transparent Boundaries

1. **Free-Tier Quotas & SLAs:** External free tiers (Groq: 100 RPD/model, OpenRouter `:free`: 50 RPD, Cloudflare: 10K Neurons/day, Gemini per-project limits) are unsuitable for high-volume commercial SLAs without upgrading or adding dedicated credits.
2. **Confidential Data on Free Tiers:** Gemini free tier may use prompts to improve products (with human review). Use `confidentialOnly: true` to block training-eligible tiers, or run local models (Ollama / `llama.cpp`).
3. **Single-Region & In-Memory Fallback Limits:** Workflow idempotency receipts currently use bounded per-instance memory (`src/lib/workflows/engine.ts`) — extend to Redis before scaling multi-instance concurrent workflows.
4. **Outbound `http_request` Workflow Node:** Intentionally blocked by default until a per-workspace origin allowlist is configured.
5. **Simulated / Approximate Lab Features:** Tokenizer preview in `/workspace/model-lab` is approximate, and vLLM batching / PagedAttention views are **educational simulations**, not live GPU telemetry.
6. **Hardware-Dependent Capabilities:** Computer Use (#80), real LoRA/distillation/quantization training runs, and live vLLM GPU serving require local/dedicated GPUs outside the ₹0 serverless cloud stack.
7. **Live Staging Acceptance Pending:** Deployed Firebase Auth/rules/indexes, live Upstash Redis/QStash, Cloud Run TLS/delegation, and Gmail delivery still require an authorized live staging acceptance pass before merging `staging` → `main`.
8. **Dark Mode:** Light **Aurora Porcelain** is canonical today (`dark_mode` flag reserved for future token implementation).
9. **Main Branch Dependabot Backlog:** GitHub reported 103 alerts on default branch `main` (older lockfiles); merging updated `staging` + targeted audits should be completed on an authorized release.
