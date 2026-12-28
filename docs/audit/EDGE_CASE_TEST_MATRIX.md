# Astras AI — Edge-Case & Failure Testing Matrix (`staging` @ `06c1927`)

Honest scope note: not every theoretical edge case can be exhaustively verified. Each row clearly marks **`PASS`**, **`FAIL / GAP`**, **`MOCKED`**, or **`UNTESTED`**.

| Category / Edge Case | Target Feature / Path | Verification Status | Finding / Evidence |
| --- | --- | --- | --- |
| **Empty input** | `extract_claim_evidence`, `/api/evals/run`, forms | **PASS** | `emptyClaimsOk: false` (`Invalid tool input schema.`) in `AI_OUTPUT_EVALUATION_RESULTS.json`. |
| **Wrong tool arg schema** | `audit_invoice_csv` (`{ csv }` vs `{ csvText }`) | **PASS** | Rejected cleanly by Zod registry schema. |
| **Oversized payload / chunked body** | `parse-file`, `voice-transcribe`, `whatsapp-rag`, `whatsapp-process` | **FAIL / GAP [P1]** | Check spoofable `Content-Length` before `formData()`/`req.text()`; FastAPI `Bounded*Route` passes. |
| **ZIP bomb spoofed header** | `backend/app/services/file_parser.py:30-56` | **FAIL / GAP [P2]** | Trusts declared `file_size`/`compress_size`; needs streamed decompressed byte cap. |
| **Oversized MCP stream (>128 KB)** | `src/lib/agent/mcp/client.ts` | **PASS (unit)** | Streams via `node:https` & destroys `res`/`req` immediately (`sprint-b-hardening.test.ts`). |
| **Workflow `loop`/`transform` amplification** | `src/lib/workflows/engine.ts:185-237` | **FAIL / GAP [P1]** | `{{prev}}` × 62 × 5 loops → heap OOM crash; no `MAX_NODE_OUTPUT_CHARS` cap. |
| **Duplicate / mixed-currency CSV** | `invoiceAudit.ts` | **PASS (unit)** | Detects duplicates & `MIXED`; UI `estimatedAnnual` missing currency code (`InvoiceAuditorStudio:521`). |
| **Doc Studio file size limit** | `DocStudioView.tsx:86,386` | **FAIL / GAP [P2]** | UI promises `3 MB`, client rejects `> 2.2 MB`. |
| **Unicode / multilingual query** | RAG eval (`ev-6-multilingual`) | **PASS (local)** | Hindi/English mixed query matched `15,000` (`AI_OUTPUT_EVALUATION_RESULTS.json`). |
| **Unanswerable RAG question** | `ev-5-unanswerable`, `rag-chat` | **PARTIAL [P1]** | `evalRunner` missed `SOC2-CERT-99999` cleanly; `rag-chat` still falls back to `sampleRepresentativeChunks` on `mode === 'none'`. |
| **Invisible Unicode / XML breakout** | `piiGuard.ts:106,198`, RAG/tool prompts | **FAIL / GAP [P2]** | Misses `</sources>`, `</evidence>`, `U+E0000`–`U+E007F`. |
| **HTML XSS `<svg/onload>` / `window['fe'+'tch']`** | `htmlSanitizer.ts:91`, `html_sanitizer.py` | **FAIL / GAP [P1]** | Regex bypasses exist (mitigated by `sandbox="allow-scripts"` without `allow-same-origin`). |
| **Unauthenticated protected APIs** | `/api/observability/snapshot`, `/api/workflows/run`, `/api/approvals/*`, etc. | **PASS (E2E + live)** | `401`/`403` verified locally (`workspace.spec.ts`) & live staging (`401`). |
| **Unauthenticated Office parse / `brand_snapshot`** | `parse-file:135`, `agent/run:107-115` | **FAIL / GAP [P1/P2]** | Anonymous callers invoke FastAPI Office parsing & 1,536-token `brand_snapshot`. |
| **Workspace `viewer` running workflows/agents** | `workflows/run`, `orchestrator/run` | **FAIL / GAP [P2]** | Missing `workflows:run`/`agents:run` RBAC check. |
| **Peer-admin demotion → delete** | `store.ts:224-332` | **FAIL / GAP [P1]** | `POST .../members` bypasses `canRemoveWorkspaceMember` hierarchy check. |
| **Self-approval destroys checkpoint** | `workflows/engine.ts:527`, `orchestrator/engine.ts:113` | **FAIL / GAP [P1]** | Consume-before-validate deletes checkpoint before rejecting `409`. |
| **`dryRunNoLlm` flip on approval resume** | `approvals/[runId]/decision/route.ts:25,99` | **FAIL / GAP [P1]** | `dryRunNoLlm` not persisted in checkpoint. |
| **Workflow idempotency race & conflict** | `executeWorkflow` (`50` concurrent + race) | **PASS (local + CI)** | `run2`/`run3` returned `conflict: true`; Redis `2/2` passed in CI `#41`. |
| **Last-admin concurrent deletion** | `deletion.ts:53-62`, `admin/users/route.ts` | **FAIL / GAP [P1]** | Non-transactional check allows zero active admins. |
| **HTTP 429 / provider outage / timeout** | `gateway/execute.ts`, `responder.ts` | **MOCKED PASS / PARTIAL** | Gateway trips cooldowns; 10 direct-fetch callers skip cooldowns & `res.body.cancel()`. |
| **Redis outage** | `/api/mcp`, `/api/evals/run`, legacy routes | **PARTIAL [P2]** | Enterprise routes fail closed; 20+ legacy routes fall back to memory. |
| **Browser Clear during in-flight agent call** | `AgentWorkspace.tsx:379-448` | **FAIL / GAP [P1]** | No `AbortController`; stale reply repopulates cleared thread. |
| **Mobile `Live Preview` error visibility** | `DemoPreviewBuilder.tsx:318,393` | **FAIL / GAP [P1]** | Errors hidden when `mobileView === 'preview'`. |
| **iOS `<16px` input auto-zoom** | `AskAI.tsx:188` | **FAIL / GAP [P2]** | `text-[13.5px]` triggers zoom on focus. |
| **Multi-role authenticated live staging** | `owner`/`admin`/`member`/`viewer`/`non-member` | **UNTESTED** | No isolated staging test accounts/tokens in shell. |
| **Live LLM free-tier provider calls** | Groq / Gemini / OpenRouter / Cloudflare | **UNTESTED** | Intentionally skipped to preserve ₹0 quotas. |
