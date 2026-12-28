# Astras AI — Deep Application & AI Security Audit (`staging` @ `06c1927`)

Independent Tier-3 read-only review covering OWASP Web Top 10, API Security, and OWASP LLM Top 10. Zero credentials exposed, zero destructive tests run against production.

---

## 1. Status of Prior Findings (`F-01`–`F-25`) Post-`06c1927`

- **Fully Resolved:** `F-04` (observability AuthZ), `F-09` (MCP client DNS pinning & `128 KB` streaming abort).
- **Mostly Fixed (minor residuals):** `F-02` (`canonicalizeValue` + Lua owner-token unlock fixed; `saveReceipt` boolean discarded at `workflows/engine.ts:820,870`; `awaiting_approval` skips receipt; `L780` drops `effectiveConfidential`).
- **Still P1 Open / Partial:** `F-01`, `F-03`, `F-05`, `F-07`, `F-08`, `F-10`, `F-11`, `F-12`, `F-13`, `F-14`, `F-21`, `F-23`, `F-24`.
- **Documented Architectural Risks:** `F-22` (CSP `'unsafe-inline'`), `F-25` (Cloud Run `allUsers` + `X-Internal-Secret`).

---

## 2. P1 Security Findings (Release-Gate Blockers)

1. **`SEC-01` (`F-03-A`) — HITL Checkpoint-Destruction DoS (Consume-Before-Validate)**
   - `workflows/engine.ts:527-565`, `orchestrator/engine.ts:113-155`. `consumePersistentJson` (`GET+DEL`) executes *before* checking `selfApprovalBlocked`, `expired`, `workflowHash`, `workflowId`, or `workspaceId` → creator admin or bad-payload reviewer permanently destroys the pending checkpoint while returning `409`.
   - **Fix:** `readPersistentJson` → validate all invariants → Lua compare-and-delete.

2. **`SEC-02` (`F-03-B`) — `dryRunNoLlm` Flip & Unchecked `payloadHash` on Workflow Resume**
   - `workflows/engine.ts:32-49,527-600`, `approvals/[runId]/decision/route.ts:25,99`. Reviewer can flip `dryRunNoLlm: true → false` and trigger real LLM calls on a dry-run submission; `ckpt.payloadHash` is never verified. Also `approvals` skips `workflow_studio`/`agent_studio` flags & daily quotas, and workspace `viewer` can call `/api/workflows/run` & `/api/orchestrator/run`.

3. **`SEC-03` — Workspace Peer-Admin Demotion Bypass & RBAC TOCTOU**
   - `src/lib/workspace/store.ts:224-332`, `members/route.ts:78-112,149-160`. Admin A can call `POST .../members` to demote peer Admin B to `'viewer'` (`canAssignWorkspaceRole('admin', 'viewer') === true`, never checks existing member's role), then `DELETE` B — bypassing `canRemoveWorkspaceMember`. Actor's role is never re-read inside the Firestore transaction.

4. **`SEC-04` — Workflow `loop` / `transform` Exponential String Amplification (OOM DoS)**
   - `src/lib/workflows/engine.ts:185-191,220-237`. Single request with `template: "{{prev}}".repeat(62)` and `maxIterations: 5` on `20 KB` input expands to `~4.7 GB` → instant Node.js heap crash (even with `dryRunNoLlm: true`!).
   - **Fix:** Enforce `MAX_NODE_OUTPUT_CHARS = 32_000` before `replaceAll`.

5. **`SEC-05` (`F-07`) — Confidential Routing Misclassification & PII Redaction Gaps**
   - `providerBudget.ts:747` fails open when `trainsOnData` is `undefined` (`groq`, `openrouter`); `modelRegistry.ts:132` falsely declares `openrouter/free` as `trainsOnData: false`.
   - `policyGuard.ts:46-52` only masks Luhn cards & spaced Aadhaar; `piiGuard.ts:128-188` misses contiguous/hyphenated Aadhaar, `ghp_`/`cfat_`/`xoxb_`/`rk_live_`, JWTs, PEM headers, and emails (`redactEmails` never enabled). 7 routes skip `redactPiiText()`.

6. **`SEC-06` — Regex HTML Sanitizer Bypasses (TS & Python)**
   - `src/lib/demo/htmlSanitizer.ts:91`: slash-delimited `<svg/onload=alert(1)>` & `<img/onerror=alert(1) src=x>` bypass `\s+on`.
   - Inline script blocklists bypassed by `window['fe'+'tch']()`, `location='https://evil.com'`, `window.open(...)`, `document.write(...)`; Python lacks `localStorage`/`sendBeacon`/`WebSocket`/`import(`. Both allow `data:image/svg+xml;`.
   - *(Mitigated by defense-in-depth `sandbox="allow-scripts"` without `allow-same-origin` + `default-src 'none'` on downloads.)*
   - **Fix:** Replace regexes with AST sanitizers (`DOMPurify`/`parse5` in TS, `nh3`/`bleach` in Python); drop `data:image/svg+xml`.

7. **`SEC-07` — Incomplete Account Deletion & Last-Admin Race**
   - `src/lib/account/deletion.ts:5-14,50-112`. Leaves `workspace_members` (`email` PII), owned `orgs`/`workspaces`, `workspace_audit_logs` (`actorEmail`), `admin_logs`, Redis state; non-transactional last-admin check allows concurrent deletion of last 2 admins; `.limit(5)` breaks if 5 disabled admins precede 1 active admin. Same mutual-demotion race in `admin/users/route.ts:135,187-205`.

8. **`SEC-08` (`F-01`/`F-08`/`F-05`) — Quota, Cost & Non-Gateway Gaps**
   - `rag-chat:64` & `responder.ts:253` still fire-and-forget omitting `model`; `imageGenerator:290` & `responder:266-277` skip per-fallback reservation; `PlaygroundView.tsx:207` still hardcodes `Actual Cost: ₹0`; `resolveActualCostUsd()` still returns `0` without billing verification.

---

## 3. P2 & P3 Security Findings

- **`SEC-09` [P2] Unauth `brand_snapshot` bypass** in `/api/agent/run:107-115,301,532-580` (skips auth, consent, quota, invokes 1,536-token `authenticated` mode).
- **`SEC-10` [P2] ZIP bomb spoofed header metadata** in `backend/app/services/file_parser.py:30-56` (enforce actual streamed decompressed byte caps).
- **`SEC-11` [P2] Member email enumeration oracle** (`members/route.ts:84-97`: `404` vs `400` reveals account existence).
- **`SEC-12` [P2] XML boundary breakout & hidden prompt-injection gaps** (`piiGuard.ts:106,198` misses `</sources>`, `</evidence>`, `</question>`, `</transcript>`, Unicode tag chars `U+E0000`–`U+E007F`; `agent/run:690-697` skips `runPolicyGuard` on history turns).
- **`SEC-13` [P2] MCP batch amplification & missing `Origin` check** (`mcp/route.ts:41-95`: batch of `10` = `1` rate-limit unit; no `Origin`; `GET` returns `200` vs `405`; `server.ts:126,189,252`).
- **`SEC-14` [P2] QStash optional `sub` check + chunked webhook body reads** (`qstash.ts:199`, `whatsapp-rag:55`, `whatsapp-process:36`, `parse-file:120`, `voice-transcribe:187`).
- **`SEC-15` [P2] FastAPI leftmost XFF spoofing & unused HMAC headers** (`demo.py:50-66`, `session.ts:220-239`).
- **`SEC-16` [P2] Widespread `failClosed: false` rate limits** across 20+ legacy tool/admin/account/auth/preview/contact routes; missing GET rate limits on `workspaces`, `members`, `audit`, `metrics`; IPv6 not `/64`-normalized (`http.ts:56-75`).
- **`SEC-17` [P3] Session logout skips `revokeRefreshTokens(uid)`** (`auth/session/route.ts:186-221`).
- **`SEC-18` [P3] TS CSV formula regex misses leading spaces / `\n`** (`docStudio.ts:127`).
- **`SEC-19` [P3] `redTeam.ts:67-79` overstates `LLM05` & `LLM06` as `'mitigated'`**; `wa-msg:${msg.id}` unhashed; `localhost:3000` kept in `SELF_ORIGINS` (`rag-widget-chat:25`, `rag-leads:23`); `frame-src` hardcodes `astras-ai-main.firebaseapp.com`.

## 4. Verified Solid Security Controls
- DNS-pinned anti-SSRF (`referenceExtractor.ts`, `mcp/client.ts`, `scraper.py`).
- Strict deny-by-default `firestore.rules` for all server-only collections.
- Defense-in-depth `sandbox="allow-scripts"` (no `allow-same-origin`) + `default-src 'none'` on downloaded previews.
- Transactional profile `disabled`/`deletionPending` admission checks (`previews.ts`, `usage.ts`).
- Atomic Redis Lua rate limits & quota reservations (`rateLimit.ts`), `safeJsonLd.ts`, ReportLab XML escaping, verified-email admin bootstrap (`adminRole.ts`).
