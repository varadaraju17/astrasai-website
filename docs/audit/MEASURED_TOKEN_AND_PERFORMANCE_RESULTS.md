# Astras AI — Measured Token & Local Performance Results (`2e3286d`)

> **Important Distinction:** All numbers below are **measured locally in-process** (deterministic Vitest, `0` live LLM calls, `0` Redis/Firestore network RTT). They are **NOT** live production latency or TTFT figures.

---

## 1. Context Compaction (Measured)

- **Test:** 6 evidence sections (`"Astras AI enterprise policy section. " × 120` each), target budget `1,200` tokens.
- **Raw Estimated Tokens:** **`6,660`**
- **Compacted Estimated Tokens:** **`1,127`**
- **Measured Reduction:** **`83.1%`** (`truncated: true`)

---

## 2. Workflow Concurrency & `SEC-04` OOM Guard (Measured)

| Scenario                                                     | Requests |                      Errors | Wall Time |       Throughput |       P50 |       P95 |       P99 |
| ------------------------------------------------------------ | -------: | --------------------------: | --------: | ---------------: | --------: | --------: | --------: |
| Valid dry-run DAG (`start → transform → loop(3) → output`)   |     `50` |                     **`0`** | `3.31 ms` | `15,105.7 req/s` | `1.15 ms` | `1.83 ms` | `3.27 ms` |
| `SEC-04` OOM amplification (`{{prev}}` × 62 on `1 KB` input) |     `50` | **`50/50` safely rejected** |   `<5 ms` |                — |         — |         — |         — |

- Every amplification request returned cleanly: `"Transform output exceeds 32000 character safety limit."` (`0` heap crash).

---

## 3. Verified Model Routing & Privacy Inventory (`GATEWAY_MODELS` + `TIERED_FREE_MODELS`)

| Tier         | Primary Free-Tier Models (`ALLOW_PAID_INFERENCE=false`)                                                                                                           | Task Mapping (`TASK_MODEL_TIER`)                              |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| **`low`**    | `groq:openai/gpt-oss-20b` (`512` max), `gemini:gemini-3.1-flash-lite` (`512` max)                                                                                 | `intent_route`, `brand_sample`, `claim_summary`, `chat_guest` |
| **`medium`** | `gemini:gemini-3.5-flash-lite` (`4096`), `groq:openai/gpt-oss-20b` (`2048`), `openrouter:openrouter/free` (`4096`, **`trainsOnData: true`** — fixed in this pass) | `doc_structure`, `website_builder`, `chat_auth`               |
| **`high`**   | `groq:openai/gpt-oss-120b` (`2048`), `gemini:gemini-3.5-flash-lite` (`8192`), `openrouter:openrouter/free` (`8192`, `trainsOnData: true`)                         | `security_review`                                             |

- **Total Registered Gateway Models:** **`7`** (`freeTier: true` enforced).
- **Live Free-Tier Latency & Token Comparison (`5/5` HTTP `200`, `$0.00` billed):**
  - `groq:openai/gpt-oss-20b`: **`580 ms`**, `174` in / `164` out = `338` total
  - `groq:openai/gpt-oss-120b`: `635 ms`, `174` in / `141` out = `315` total
  - `gemini:gemini-3.5-flash-lite`: **`662 ms`**, `112` in / `46` out = **`158` total** (best speed + citation + token balance)
  - `gemini:gemini-3.1-flash-lite`: `912 ms`, `112` in / `40` out = **`152` total**
  - `openrouter/free` (`recursive/flint-v1.1:free`): `3,142 ms`, `102` in / `180` out = `282` total (truncated at `max_tokens: 180` — keep last-resort fallback only)

---

## 4. Known Runtime Perf Gaps (Code Verified, Live Load Pending)

- Live Upstash Redis concurrency (`RESERVE_TPM_LUA` atomicity & `storageMode: 'redis'` failover) runs in GitHub Actions CI (`Integration (Redis & Firestore Emulator)` **GREEN** on `#43`), not against live staging Upstash from this shell.
- Production TTFB/TTFT depends on serverless cold starts, external LLM queue wait, and 5–6 sequential Redis checks per request (documented in `PERFORMANCE_AND_LOAD_TEST_REPORT.md`).
