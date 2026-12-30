# Astras AI Shield — Egress Enforcement & Security

## Outbound Coverage (Verified via `scripts/shield/check-egress.mjs`)
**17 / 17** external AI provider transport files reference a Shield / `piiGuard` guard (`PASS`).

All 6 previously unguarded transport bypasses closed in Stage S2:
1. `src/lib/ai/gateway/execute.ts` — `protectOutboundPrompt` on `prompt` + `systemPrompt` before dispatch (all callers: `gateway/chat`, `workflows/engine.ts`, `agent/orchestrator/engine.ts`).
2. `src/lib/ai/responder.ts` — `protectOutboundPrompt` across all messages in `sanitizeHistoryForDispatch`.
3. `src/lib/agent/llmRouter.ts` — `protectOutboundPrompt` before Groq/Gemini intent classification.
4. `src/lib/demo/providers.ts` — `protectOutboundPrompt` inside `callGemini` and `callOpenRouter`.
5. `src/app/api/tools/parse-file/route.ts` — `protectOutboundPrompt` on OCR prompt text before Gemini Vision.
6. `backend/app/services/llm_providers.py` — `redact_outbound_text` (`backend/app/core/shield_policy.py`) inside `call_gemini` and `call_openrouter`.

## Fail-Closed & Streaming Guarantees
- If `protectOutboundPrompt` encounters an unexpected internal error, it returns `{ allowed: false, blockedReason: 'shield_guard_error' }` — raw input is never forwarded.
- Unregistered destinations default to `india-strict` + `blockHighRiskSecrets: true`.
- `createStreamingShieldGuard` (`src/lib/shield/protection/outputGuard.ts`) keeps a bounded `64`-char holdback buffer across SSE deltas so split Aadhaar/PAN/UPI/phone tokens are never emitted raw.

## Explicit Non-Claims & Modalities
- Text redaction cannot inspect raw uploaded **image bytes** (`parse-file`) or **audio bytes** (`voice-transcribe`); those remain gated by explicit user consent and should not receive unredacted confidential media.
- Regex prompt-injection detection (`src/lib/agent/rag/piiGuard.ts`) is defense-in-depth, not a standalone security boundary.
- Free-tier provider APIs are not approved for raw confidential PII even with redaction enabled.
