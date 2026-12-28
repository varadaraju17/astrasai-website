# Astras AI V4.1 — Performance & Token Optimization Report

- **Environment:** Local macOS Node `v22.24.0`, deterministic provider mocks (`₹0` spend). Local measurements are distinct from deployed multi-instance production telemetry.
- **Adaptive Routing (`src/lib/ai/routingProfiles.ts`):** Enforces `deterministic -> low -> medium -> high -> 503` ladder within `contextWindow` and `trainsOnData === false` (`isConfidential`), plus `measureTokenSavings()` reporting `'effective' | 'quality_degraded' | 'no_savings'`.
- **Semantic Cache Invalidation (`src/lib/ai/semanticCache.ts`):** Keyed by `${workspaceId}:${aclTag}:${modelId}:${promptVersion}:${normalizedHash}` with TTL expiry, `purgeWorkspaceSemanticCache`, and unconditional `confidentialOnly` bypass.
- **Bounded Concurrency (`tests/v4.1-sprint7-8-release.test.ts`):**
  - `20` concurrent `executeParallelWorkflowWaves` runs completed (`20/20`, `0` errors).
  - `10` concurrent workspace-isolated `setSemanticCache`/`getSemanticCache` writes verified with `0` cross-tenant bleed.
- **Gateway Latency & TTFT (`src/lib/ai/healthRouter.ts`):** `computeLatencyStats` computes `p50`, `p95`, `p99`, `ttftMs`, `ttftP50Ms`, and `ttftP95Ms` over observed samples.
