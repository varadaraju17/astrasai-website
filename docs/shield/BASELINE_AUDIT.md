# Astras AI Shield — Baseline Audit (Stage S0)

- **Branch:** `staging`
- **Base Commit:** `fc69e92` (`origin/main`: `fd839f1` — untouched)
- **Date:** 2026-12-31
- **Budget:** ₹0 (`ALLOW_PAID_INFERENCE=false`)
- **Positioning:** DPDP-aligned privacy engineering and AI data protection (no statutory certification or Consent Manager registration claimed).

## 1. Existing Guarded vs Unguarded Outbound AI Transport Files

Baseline scan via `node scripts/shield/check-egress.mjs`:
- **Already referencing `piiGuard` / `redactPiiText`:**
  - `src/app/api/gateway/chat/route.ts` (route-level only — direct `execute.ts` callers bypassed)
  - `src/app/api/gateway/stream/route.ts`
  - `src/app/api/tools/brand-snapshot/route.ts`
  - `src/app/api/tools/doc-structure/route.ts`
  - `src/app/api/tools/marketing-run/route.ts`
  - `src/app/api/tools/rag-chat/route.ts`
  - `src/app/api/tools/rag-embed/route.ts`
  - `src/app/api/tools/rag-search/route.ts`
  - `src/app/api/tools/rag-sync/route.ts`
  - `src/app/api/tools/rag-url/route.ts`
  - `src/app/api/tools/rag-widget-chat/route.ts`
  - `src/app/api/tools/voice-transcribe/route.ts`
  - `src/lib/agent/imageGenerator.ts`
  - `src/lib/whatsapp/handlers.ts`
- **Confirmed Unguarded Transport Bypasses (to be closed in Stage S2):**
  1. `src/lib/ai/gateway/execute.ts` — central gateway used by `workflows/engine.ts` and `agent/orchestrator/engine.ts`.
  2. `src/lib/ai/responder.ts` — uses legacy `redactSensitivePromptText` (not unified Shield egress).
  3. `src/lib/agent/llmRouter.ts` — `classifyIntentWithLlm` sends raw user message snippets.
  4. `src/lib/demo/providers.ts` — `callGemini` / `callOpenRouter` send raw demo briefs.
  5. `src/app/api/tools/parse-file/route.ts` — Gemini Vision OCR prompt text unguarded (raw image bytes remain gated by explicit consent).
  6. `backend/app/services/llm_providers.py` — FastAPI Gemini/Groq/OpenRouter calls lack Python Shield parity.

## 2. Confirmed 7-Case Redaction Baseline Gaps (`piiGuard.ts`)

Reproduced locally with Node 22 native TS (zero LLM calls):
- **Masked (3/7):** `labelled_aadhaar`, `pan`, `phone`
- **Missed (4/7):** `kannada_aadhaar` (`ಆಧಾರ್: ೨೩೪೧ ೨೩೪೧ ೨೩೪೧`), `upi_known` (`demo@okaxis`), `upi_generic` (`user.name@upi`), `email_default` (`hello@example.invalid`)

## 3. Existing Reusable Assets
- `src/lib/agent/rag/piiGuard.ts` — imported by **26 files**; kept as a 100% backward-compatible thin wrapper over `src/lib/shield/`.
- `src/lib/security/providerBudget.ts` — kill switch, free-model allowlist, cooldowns.
- `firestore.rules` — default-deny catch-all at line 174; existing `account_deletions` & SHA-256 `workspace_audit_logs` patterns ready for Wave B.
- `docs/concepts-160.json` — 14 mapped concept IDs (`6, 8, 17, 18, 21, 67, 113, 121, 122, 125, 127, 128, 136, 138`).
- `backend/requirements.txt` — 13 lean packages (no Presidio/spaCy/PyTorch); pure deterministic TS + pure Python parity avoids 1–2 GB container bloat.
