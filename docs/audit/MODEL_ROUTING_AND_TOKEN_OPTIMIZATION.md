# Astras AI — Model Routing, Inventory & Token Optimization Audit (`staging` @ `06c1927`)

---

## 1. Complete Model Inventory

### Text / Chat / Multimodal Models
| Provider | Model ID | Tier | Ctx / Max Out | Budget (`providerBudget.ts`) | `trainsOnData` | Live Callers | Fit Assessment |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `groq` | `openai/gpt-oss-120b` | `high` | 131k / 4,096 | 100 RPD, 200k TPD, 8k TPM, 10 RPM | `false` *(omitted in budget map)* | `responder.ts:104`, `gateway/execute.ts`, `orchestrator` | **Over-used:** `responder.ts` tries `120b` first even for **guest chat** (`chat_guest: 'low'`). |
| `groq` | `openai/gpt-oss-20b` | `low` | 131k / 4,096 | 100 RPD, 200k TPD, 8k TPM, 10 RPM | `false` *(omitted in budget map)* | `responder.ts:105`, `llmRouter.ts:93`, `rag-chat:285`, `brand-snapshot:117`, `gateway/execute.ts` | Good `low` default; `responder.ts:183` overrides `512` cap with `900`/`1536`. |
| `groq` | `qwen/qwen3.8-27b` | `medium` | 65k / 4,096 | 100 RPD, 200k TPD, 8k TPM, 10 RPM | `false` *(omitted in budget map)* | `gateway/execute.ts` only | Unused on all live routes (missing from `TIERED_FREE_MODELS`). |
| `gemini` | `gemini-3.5-flash-lite` | `medium` | 1M / 8,192 | 500 RPD, 1M TPD | **`true`** | `responder.ts`, `llmRouter`, `imageGenerator`, `localGenerator`, FastAPI, 7 tool routes, `whatsapp` | **Over-used for `low` text tasks** (intent routing, short summaries, RAG snippets). Vision needed only for OCR/image-to-doc. |
| `gemini` | `gemini-3.1-flash-lite` | `low` | 1M / 4,096 | 500 RPD, 1M TPD | **`true`** | `responder.ts:107`, `localGenerator`, FastAPI, `gateway/execute.ts` | Under-used on `low`-tier routes. |
| `openrouter` | `openrouter/free` | `medium` | 65k / 4,096 | 50 RPD, 200k TPD, 20 RPM | **`unknown`** *(labeled `false` in registry — **P1**)* | `responder.ts`, `localGenerator`, FastAPI, `brand-snapshot`, `gateway/execute.ts` | Good last-resort fallback; **must be blocked for `isConfidential: true`** (third-party free endpoints). |
| `cloudflare` | `@cf/meta/llama-3.1-8b-instruct` | `low` | 32k / 2,048 | 120 RPD, 300k TPD | `false` | `gateway/execute.ts` only | Unused on live routes; `supportsJsonMode: false`. |
| `cloudflare` | `@cf/openai/gpt-oss-20b` | — | — | 100 RPD, 250k TPD | `false` | **None** | **Orphaned allowlist entry** (missing from `GATEWAY_MODELS`). |

### Non-Chat Models (Embeddings, STT, Image, TTS)
| Provider | Model ID | Modality | Budget | `trainsOnData` | Callers |
| --- | --- | --- | --- | --- | --- |
| `gemini` | `gemini-embedding-001` (768-dim) | Embeddings | 1,500 RPD, 1M TPD | **`true`** | `rag-embed`, `rag-search`, `rag-widget-chat`, `whatsapp` |
| `groq` | `whisper-large-v3-turbo` | STT | 2,000 RPD, 2M TPD, 20 RPM | unspecified | `voice-transcribe`, `whatsapp` |
| `cloudflare` | `flux-2-klein-9b` / `4b` / `flux-1-schnell` / `lucid-origin` / `phoenix-1.0` | Image | 100 RPD each | `false` | `imageGenerator.ts` (fallback chain; only 1 unit reserved upfront) |
| `edge-tts` (Py) | 5 neural voices (`en-IN`/`en-US`/`en-GB`) | TTS (MP3) | User quota 5/25/50 day (no global kill switch) | External MS | `voice-tts` → FastAPI `/tts` |

---

## 2. Critical Quota & Routing Defects

1. **[P1] `reserveModelCall()` Bypassed on 16/17 Outbound Paths:** Only `src/lib/ai/gateway/execute.ts:271` calls `reserveModelCall()` (per-model `rpd`/`tpd`/`rpm`/Lua `tpm`). All other routes call `reserveProviderCall()` (aggregate daily RPD only).
2. **[P1] Gemini Aggregate Cap (`500`) vs Embedding Cap (`1,500 RPD`):** `rag-embed/route.ts:110` charges up to `24` units/call against `provider:gemini:${day}` (`500` limit). **~19 full embedding batches trip the `92%` maintenance threshold (`460`) and take down ALL Gemini chat, OCR, RAG, marketing, doc studio, and image prompt enhancement.** Separate `gemini-embed` bucket immediately!
3. **[P1] Guest Chat Routed to `gpt-oss-120b`:** `responder.ts:103-109` ignores `TASK_MODEL_TIER.chat_guest = 'low'` (`tieredModels.ts:56`).
4. **[P1] `trainsOnData` Fail-Open:** `providerBudget.ts:747` checks `if (isConfidential && quota?.trainsOnData)` — omitting `trainsOnData` on `groq`/`openrouter` permits confidential routing to `openrouter/free`!
5. **[P1] 10 Direct-Fetch Callers Skip Circuit Breakers & `res.body.cancel()`:** `brand-snapshot`, `doc-structure`, `marketing-run`, `parse-file`, `rag-chat`, `rag-embed`, `rag-search`, `rag-widget-chat`, `voice-transcribe`, and `whatsapp/handlers.ts`.
6. **[P1] Uncounted Token Paths (`F-08` residuals):** `rag-chat/route.ts:64` & `responder.ts:253` still fire-and-forget omitting `model`; `responder.ts:185` omits `stream_options: { include_usage: true }`; embedding tokens untracked; `tpmRes.retryAfter === 60` mislabels `:00` TPM exhaustion as `'unavailable'`.

---

## 3. Token Optimization & Context Engineering Findings

*(Zero fabricated percentages — only directly measured facts!)*

- **Measured Context Compaction (`AI_OUTPUT_EVALUATION_RESULTS.json`):** `compactEvidenceSections()` compacted `15,882` chars (`3,972` est. tokens) → `3,609` chars (`903` est. tokens) = **`77.3%` est. token reduction** (`truncated: true`).
- **System Prompt Waste (`knowledgeBase.ts:80-112`):** Full pricing table (12 plans INR+USD), client profiles, FAQs, founder bio, and payment terms resend on **every turn** of `/api/ask`, `/api/agent/run`, and unnecessarily on `agent/run:572` `brand_snapshot`. Fix: split into ~150-word core + intent-gated pricing/KB injection.
- **Demo Builder Prompt (`shared/demo-prompt.json`):** `systemPrompt` = **`3,990` chars (~997 tokens)/call**. Byte-identical copy at `backend/app/services/demo_prompt.json` (`7,548 B`) — add CI equality assertion.
- **Conversation History Caps:** `/api/ask` sends up to `12` turns / `12,000` chars; `AgentWorkspace` sends `8` msgs / `10,800` chars; `rag-chat`, `rag-widget-chat`, `whatsapp` send `0` turns. Trim guest `/api/ask` to `6` turns and reuse `rewriteFollowUpQuery` (0 tokens) for widget/WhatsApp follow-ups.
- **Output Cap Override:** `responder.ts:183,210` overrides `tieredModels.ts` `low: 512` with `900`/`1,536` (Groq/OR) and `768`/`1,024` (Gemini). Respect `spec.maxOutputTokens`.
- **TPM Pre-Reservation Over-Blocking:** `gateway/execute.ts:238` reserves full `maxTokens` upfront against Groq `8k TPM` with no post-call delta reconciliation — throttling short answers to ~3 calls/min.
- **Retry Multiplication:** `workflows/engine.ts:593-610` outer retries (`2`) × `executeGatewayChat` (`7` models) = **worst-case `21` LLM calls for 1 node**; `brand-snapshot` fires `3` parallel LLM calls per click without cooldown checks.
- **Missing Low-Cost Caches:** Exact Redis cache exists only for 1-turn guest `/api/ask` FAQs (6h) and URL scrapes (30m–1h). Add exact Redis caches for `llmRouter` normalized intents and `brand-snapshot` (`brand+industry+region`, 6–24h TTL).
- **Load Balancing Reality:** Sequential waterfall fallback sorted by `(preferredModelId, |tier distance|, estimatedRpd desc)` — **not** latency-aware or remaining-quota-weighted load balancing.
