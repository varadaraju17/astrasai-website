# Astras AI — AI Agent Quality, Differentiation & Execution Audit (`staging` @ `06c1927`)

---

## 1. Agent & Template Inventory (+ Overlap Analysis)

| Surface | Count | Purpose | Differentiation & Redundancy Findings |
| --- | --- | --- | --- |
| **Astra Concierge (`AskAIWidget` → `/api/ask`)** | 1 | Streaming general & agency Q&A | Overlaps `/api/agent/run` chat branch; guest uses `gpt-oss-120b` first (violates `chat_guest: 'low'`). |
| **Unified Agent Hub (`/agent` → `/api/agent/run`)** | 10 `AGENT_SKILLS` | Command router across SEO, fetch, verify, doc, invoice, voice, RAG, brand, chat, image | 3+ slash commands (`/rag`, `/audit`, `/voice`) return studio handoff cards only; `brand_snapshot` calls `astrasResponder` (polluted with agency pricing KB) instead of the dedicated `brand-snapshot` helper. |
| **Enterprise Agent Studio (`/workspace/agents` → `/api/orchestrator/run`)** | 10 `AGENT_TEMPLATES` | Bounded Supervisor → 0-token Workers → Compaction → HITL → Synthesis → Verifier | **3 near-duplicate template pairs** with identical tool allowlists, tiers, and budgets: (1) `document-analysis` ≈ `business-reporting`, (2) `customer-support` ≈ `sales-assistant`, (3) `business-research` ≈ `knowledge-base-assistant`. Recommend consolidating to 6 distinct templates. |
| **Visual Workflow Studio (`/workspace/workflows`)** | 3 `WORKFLOW_TEMPLATES` | Multi-step DAG automation | `WORKFLOW_TEMPLATES[1]` omits `true`/`false` edge labels after its `conditional` node; all templates share generic `"2026 internal pilot... 35%"` input text and never switch sample input in `loadTemplate()`. |
| **WhatsApp RAG Bot** | 1 (5 intents) | Menu, `demo`, RAG FAQ, voice STT, receipt OCR | Duplicates `voice-transcribe`, `parse-file`, and `rag-widget-chat` in `src/lib/whatsapp/handlers.ts`. |

---

## 2. Execution Correctness & Safety Audit

| Dimension | Status | Exact Evidence |
| --- | --- | --- |
| **Real Tool Calling** | Partial | Deterministic tool registry (`audit_seo_html`, `extract_claim_evidence`, `audit_invoice_csv`, `search_supplied_text`) executes with Zod validation (`AI_OUTPUT_EVALUATION_RESULTS.json`: empty claims & wrong CSV key rejected). **No native LLM function-calling loop** — supervisor selects tools deterministically via allowlist/keywords. |
| **Stop Conditions & Budgets** | Verified (with caveat) | `maxSteps` (`1..4`) and `tokenBudget` (`256..6000`) enforced in `orchestrator/engine.ts:89-90,224,386`; `compaction.ts` measured **`77.3%` est. token reduction** (`3,972 → 903` tokens). |
| **Human Approval (`HITL`)** | **P1 Partial (`F-03-A/B`)** | Fixed in `06c1927`: server forces `ACTION_INTENT_RE` regardless of client `requiresApprovalForActions: false`, workspace peer-admin approval, self-approval blocked, immutable orchestrator checkpoint fields. **Still open:** `consumePersistentJson` deletes checkpoint *before* validation (self-approval/bad-payload destroys pending run); workflow resume ignores `dryRunNoLlm` & `payloadHash`; approval endpoint skips feature flags & daily quotas; workspace `viewer` can execute runs. |
| **Workflow Engine Semantics (`F-14`)** | **P1 Partial** | `loop` / `transform` lack output length cap → **OOM amplification DoS** (`template: "{{prev}}".repeat(62)`, `maxIterations: 5`). Conditional edge skip is **1-hop only**. `hasGlobalFallbackHandler` triggers globally whenever any `error_handler` has 0 incoming edges. Unknown `mcp_tool` falls through to `{ text }`. Outer retries (`2`) × gateway fallback (`7`) = **21× worst-case LLM calls**. |
| **Cancellation / Timeout / Streaming** | Partial | `useAstraChat.ts` supports `AbortController`; **`AgentWorkspace.tsx`, `RagSandboxView.tsx`, `PlaygroundView.tsx`, and all AI studios lack Stop/Abort**; `AgentWorkspace` Clear race lets stale responses repopulate empty chat. |
| **Honest Tool Confirmation & Statuses** | **P1 Partial** | `AgentStudioView.tsx:530` prints `"Verified Output"` even when `verification` is `undefined` or `'warning'`. `orchestrator/engine.ts:498-503` logs `status: 'ok'` on `'warning'`. `workflows/engine.ts` returns `status: 'completed'` for no-op `loop`, draft-only `notification`, dry-run AI nodes, and global-recovered errors. |

---

## 3. Hallucination & Output Quality Findings (All Prompt Builders)

1. **Missing `!part.thought` Filter in 7 Gemini Call Sites [P1]:** `rag-chat`, `rag-widget-chat`, `brand-snapshot`, `doc-structure`, `marketing-run`, `voice-transcribe`, and `gateway/execute.ts` concatenate Gemini thinking parts into answers / JSON parsing. Extract one shared `extractGeminiText(data)`.
2. **Un-grounded Brand Snapshot [P1]:** `brand-snapshot/route.ts:51-63` & `agent/run/route.ts:575-579` ask a parametric LLM with no web search to list `"5 notable companies"`; regex sentiment window misclassifies negations (`"not recommended"` → `positive`).
3. **Missing No-Fabrication Guardrails [P1]:** `doc-structure/route.ts:171-180` (`"EVERY visible element"` + `"Recommended Next Steps"`), `marketing-run/route.ts:127-146` (no ban on fake ROAS/testimonials/metrics), `voice-transcribe/route.ts:91` (no ban on invented speakers/dates on noisy audio), `imageGenerator.ts:63-68` (no negative constraint against garbled text/watermarks/brand logos).
4. **Pricing Contradictions Inside AI Contexts [P1]:** `RagSandboxView.tsx:54` (`Growth ₹35,000` vs `Business ₹45,000`), `EvaluationStudioView.tsx:41` (`Starter INR 25,000` vs `₹15,000`), `knowledgeBase.ts:10-14` hardcoded constants outside `pricingData.ts`.
5. **RAG Citation & Refusal Defects [P1]:** `RagSandboxView.tsx:623` validates answers against child `c.text` instead of sent `parentText` (false `"Review Needed"` warnings); `rag-chat` falls back to `sampleRepresentativeChunks` when `mode === 'none'`; `citationVerifier.ts:127-130` ignores bare prose numbers (`"30 days"`, `"50 seats"`).
6. **Non-Streaming Truncation Hidden [P1]:** `responder.ts:382` returns HTTP `200` on `finishReason === 'length'/'MAX_TOKENS'` with zero truncation notice.
7. **Deterministic Highlights (Good):** `claimEvidence.ts` honestly avoids automated truth verdicts; `demo/prompt.ts` cleanly isolates untrusted input via random nonce fences; `modelLab/calculators.ts` labels all estimates clearly.
8. **Measured Deterministic Results (`docs/audit/AI_OUTPUT_EVALUATION_RESULTS.json`):**
   - Golden RAG eval (`6` cases incl. 1 unanswerable + 1 multilingual Hindi/English): **`83%` hit rate (`5/6`)**, `avgRecall: 83%`, `MRR: 0.8333`, `nDCG@3: 0.8333` (unanswerable `SOC2-CERT-99999` missed as expected; multilingual hit).
   - Live LLM outputs were **intentionally NOT called** to preserve ₹0 quotas and avoid non-reproducible free-tier variance.
