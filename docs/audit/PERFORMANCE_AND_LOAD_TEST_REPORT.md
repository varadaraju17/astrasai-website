# Astras AI — Performance, Load Balancing & Reliability Report (`staging` @ `06c1927`)

---

## 1. Measured Local Benchmarks (Honest Caveat: No Live Provider Traffic)

From `docs/audit/AI_OUTPUT_EVALUATION_RESULTS.json` (`dryRunNoLlm=true`, in-process Vitest, zero external LLM/Redis/Firestore calls):

| Benchmark | Measured Result | Caveat / Scope |
| --- | --- | --- |
| **50-Concurrency Workflow Load** (`WORKFLOW_TEMPLATES[1]`) | `totalMs: 6.06 ms`, `errors: 0`, `throughput: 8,252.2 rps`, `p50: 4.284 ms`, `p95: 4.852 ms`, `p99: 5.997 ms` | In-process only; excludes network, Upstash Redis REST, Firestore, and LLM TTFT. |
| **Concurrent Idempotency Race** (`3` simultaneous calls, same key) | `run1` acquired lock; **`run2` & `run3` returned `conflict: true`** | Proves exclusive lock prevents duplicate concurrent execution. *(Note: `run1` failed payload check only on synthetic `"Dup A"` input.)* |
| **Context Compaction** (`compactEvidenceSections`) | `15,882` chars (`3,972` est. tok) → `3,609` chars (`903` est. tok) = **`77.3%` token reduction** | Deterministic compaction with `truncated: true` marker. |
| **Playwright E2E Suite** | **`23/23` passed in `5.0 s`** | Local production `next start`, unauthenticated routes. |
| **CI `#41` Integration Job** | Redis `2/2` (`1s`), Firestore Emulator `4/4` (`1m 47s` incl. setup) | GitHub Actions `ubuntu-latest`, JDK 25. |

---

## 2. Load Balancing & Reliability Reality Check

- **NOT true load balancing:** `selectGatewayCandidates` (`gateway/router.ts:53-65`) uses deterministic waterfall sorting `(preferredModelId, |tier distance|, estimatedRpd desc)`. Zero latency-aware routing, zero remaining-quota weighting, zero weighted round-robin, zero concurrency semaphores/backpressure.
- **Redis REST Critical-Path Latency [P2]:**
  - `/api/ask`: **5+ serial Upstash REST RTTs** before first LLM byte (including redundant `getRateLimitCount` GET at `providerBudget.ts:340`).
  - `gateway/execute.ts` → `reserveModelCall`: **6 serial Upstash REST RTTs per candidate model**.
  - **Fix:** Collapse checks into 1 Upstash `/pipeline` or Lua script (cuts 4–5 serial RTTs/call).
- **Retry / Backoff / Jitter:**
  - `workflows/engine.ts:609`: `baseBackoff * 2 ** i` (no jitter) wrapping `executeGatewayChat` (`7` models) → **worst-case `21` LLM calls for 1 node**.
  - Python `llm_providers.py:21`: cooldown map is process-local (not shared across Cloud Run replicas).
  - QStash (`whatsapp-rag`) provides real async queue retry (`retries: 2`, `60s` timeout) when configured.
- **Circuit Breakers:** Passive Redis cooldown keys (`10–600s`, no half-open probe, no error-rate window). **10 TS direct-fetch routes** bypass cooldowns completely.
- **Observability:** `metrics.ts:47` keeps a `200`-sample per-instance in-memory array populated only by `gateway/execute.ts:341` (not `/api/ask`, `/api/agent/run`, or `/api/generate-demo`).

## 3. Frontend Bundle & Render Performance
- Only **1 `next/dynamic`** import in repo (`AskAIWidget.tsx:8`); `@xyflow/react` + CSS statically imported in `WorkflowStudioView.tsx`.
- **42 files > 350 LOC** (largest client studios: `RagSandboxView` 1,065, `AgentWorkspace` 878, `VoiceStudioView` 684, `DocStudioView` 636, `InvoiceAuditorStudio` 607).
- **Good:** `next.config.mjs` enables `avif`/`webp` and `optimizePackageImports`; FastAPI uses shared `httpx.AsyncClient` (`max_connections=100, max_keepalive_connections=20`) and `asyncio.to_thread` for blocking work.
- **Live Cloud Run Cold Start Note:** `astrasai-backend` runs `min-instances: 0` (`maxScale: 3` live, `5` in `deploy-backend.yml`) — free-tier friendly with expected cold-start latency spikes.
