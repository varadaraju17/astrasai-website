# Astras AI — Backend Code Review (Next.js API + FastAPI) (`staging` @ `06c1927`)

---

## 1. API Design, Status Codes & Error Contracts

- **Inconsistent Next.js error envelopes:** `/api/ask` returns `{ error, response }`; `/api/generate-demo` returns `{ error, requiresAuth?, retryAfter?, underMaintenance? }`; `/api/agent/run` returns `{ error, requiresAuth?, requiresConsent?, skillId?, studioHref? }`; `/api/gateway/chat` returns `{ error, actualCostUsd }`.
- **Conflated status codes:**
  - `orchestrator/run/route.ts:95` returns HTTP `503` for *any* `status === 'failed'` (even budget exhaustion or invalid input).
  - `workflows/run/route.ts:90` returns HTTP `400` for *any* `status === 'failed'` (even Redis outage!).
  - `approvals/[runId]/decision/route.ts:108,127` returns HTTP `409` for *any* `status === 'failed'` (conflating Redis outage `503`, missing run `404`, and conflict `409`).
- **FastAPI inconsistency:** `doc_studio.py`, `file_parser.py`, `voice.py`, and `demo.py:130` return `{ detail }`, whereas `demo.py:173,298,308` returns `{ error }`; `demo.py` returns `502` on upstream `429` inside `delegated_attempt`.

## 2. Authentication, Uploads, Timeouts & Streaming

- **P1 — Unauthenticated Office parsing (`parse-file/route.ts:135-232`):** Proxies `.xlsx/.docx/.pdf` to FastAPI without `requireActiveUser` (IP limit 15/min only); image OCR at `:256` requires auth.
- **P1 — Pre-limit body buffering:** `parse-file/route.ts:111` & `voice-transcribe/route.ts:183` rely on spoofable `Content-Length` before `req.formData()`; `webhooks/whatsapp-rag/route.ts:53` & `jobs/whatsapp-process/route.ts:36` buffer `req.text()` before byte checks. *(FastAPI's `Bounded*Route` classes properly enforce streaming byte caps!)*
- **P1 — Uncancelled error response bodies:** `brand-snapshot`, `doc-structure`, `marketing-run`, `parse-file`, `rag-chat`, `rag-embed`, `rag-search`, `rag-widget-chat`, `voice-transcribe`, and `whatsapp/handlers.ts` omit `res.body?.cancel()` on non-ok upstream responses.
- **P2 — Timeout mismatch:** `generate-demo/route.ts:31` sets `PROXY_TIMEOUT_WITH_LOCAL_FALLBACK_MS = 24_000` (`backendTimeoutMs = 22_000`); inside `demo.py`, `ref_url` fetch (up to `8s`) + Gemini (`18s`) can exceed `22s` → `504`.
- **P2 — FastAPI minor gaps:** `llm_providers.py:126` interpolates `model` into URL without `urllib.parse.quote`; `health.py:17-20` doesn't report `groq`, `cloudflare`, or Redis status; leftmost `X-Forwarded-For` (`demo.py:50-66`) is client-spoofable behind proxies unless strictly overwritten; `X-User-Signature` / `X-Request-Timestamp` (`session.ts:220-239`) are never verified in FastAPI.
- **Verified strong FastAPI practices:** CPU/DNS/BeautifulSoup work offloaded via `asyncio.to_thread`; shared `httpx.AsyncClient` (`max_connections=100, max_keepalive_connections=20`); magic-byte checks; DNS-pinned TLS SNI safety (`scraper.py:114`).

## 3. TS ↔ Python Duplication (`1,872` LOC + `23` Direct Fetch Sites)

| Mirrored Module | TypeScript | Python | Drift Found |
| --- | --- | --- | --- |
| HTML Sanitizer | `htmlSanitizer.ts` (159 LOC) | `html_sanitizer.py` (210 LOC) | Parallel regexes; different script blocklists! |
| URL Safety / SSRF | `urlSafety.ts` (153 LOC) | `url_safety.py` (90 LOC) | Parallel IPv4/IPv6 checks. |
| Scraper | `referenceExtractor.ts` (490 LOC) | `scraper.py` (202 LOC) | TS accepts `gzip/br` (512 KB/1 MB); Python forces `identity` (512 KB). |
| Demo Prompt | `prompt.ts` + `shared/demo-prompt.json` (7,548 B) | `prompt.py` + `demo_prompt.json` (7,548 B) | Byte-identical today, **no automated sync test**. |
| Redis Cache | `redisCache.ts` (177 LOC) | `cache.py` (149 LOC) | Both lack full placeholder/protocol check on token/URL. |
| Free-Only Allowlist | `providerBudget.ts` (4 providers, 15 models) | `config.py` (2 providers, 3 models) | Python lacks Groq, Cloudflare, token budgets, kill switches, shared cooldowns. |
| WhatsApp vs Web Tools | `voice-transcribe`, `parse-file`, `rag-widget-chat` | `whatsapp/handlers.ts` | 3 duplicated pipelines with drifting prompts/timeouts. |

## 4. Unused / Orphaned Backend Code

- **`src/lib/agent/rag/docVersioning.ts`** — genuinely orphaned (test-only; 0 non-test callers in `src/`).
- **`src/lib/agent/mcp/client.ts`** — hardened (`F-09`) but 0 non-test callers in `src/`.
- **`computeTtftMs()`** (`src/lib/observability/metrics.ts:41`) — 0 production callers.
- **13 of 14 static orphan flags in `FILE_BY_FILE_AUDIT.json`** were verified false positives (actively imported by routes/components/registry).
