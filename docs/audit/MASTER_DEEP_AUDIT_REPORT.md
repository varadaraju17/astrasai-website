# Astras AI Enterprise OS — Master Deep Audit Report

- **Repository:** `https://github.com/varadaraju17/astrasai-website.git`
- **Audited Branch & SHA:** `staging` @ `06c19272659d0858945015ecb17e3282bcde522a` (synced with `origin/staging`)
- **Production Branch:** `main` @ `fd839f1861a64455fd1361c13a3227ed09bbade4` (**untouched**)
- **Expenditure:** **₹0** (read-only audit; no live paid inference, no cloud purchases, no production mutations)
- **Model Tiering Used Honestly:** Automated Python/Vitest scripts (0 LLM tokens), Tier-1 `flash` subagent (content, prompts, dead code, docs), Tier-2 `inherit` subagents (chat UX, studios, RAG, backend, routing, tokens, performance), Tier-3 `pro` subagent (OWASP security, tenant isolation, concurrency, HITL, AI safety).
- **Final Verdict:** **`NO-GO` for production (`main`) merge** — see `FINAL_RELEASE_RECOMMENDATION.md` and `PRIORITIZED_REMEDIATION_PLAN.md`.

---

## 1. Complete Audit Suite Index (17 Reports in `docs/audit/`)

1. **[MASTER_DEEP_AUDIT_REPORT.md](MASTER_DEEP_AUDIT_REPORT.md)** — Executive summary, scorecard, cross-links.
2. **[FILE_BY_FILE_AUDIT.json](FILE_BY_FILE_AUDIT.json)** — Machine-readable inventory of **`388` files (`66,265` LOC, `122` HIGH-security, `42` >350 LOC)**.
3. **[COMPLETE_FEATURE_VERIFICATION.md](COMPLETE_FEATURE_VERIFICATION.md)** — Every website, studio, tool, and enterprise feature classified (`VERIFIED`/`PARTIAL`/`SIMULATED`).
4. **[AI_AGENT_QUALITY_REPORT.md](AI_AGENT_QUALITY_REPORT.md)** — Agent inventory, overlap analysis, tool/HITL execution correctness, hallucination risks.
5. **[AI_OUTPUT_EVALUATION_RESULTS.json](AI_OUTPUT_EVALUATION_RESULTS.json)** — Measured deterministic RAG eval, red-team, tool-schema, compaction (`77.3%`), 50-concurrency load, and race-condition results.
6. **[MODEL_ROUTING_AND_TOKEN_OPTIMIZATION.md](MODEL_ROUTING_AND_TOKEN_OPTIMIZATION.md)** — Complete model inventory, quota bugs, routing gaps, token waste analysis.
7. **[FRONTEND_UI_UX_AUDIT.md](FRONTEND_UI_UX_AUDIT.md)** — Aurora Porcelain coherence, clutter, unused deps, studio-by-studio defects.
8. **[AI_CHAT_EXPERIENCE_AUDIT.md](AI_CHAT_EXPERIENCE_AUDIT.md)** — `AskAI`, `AgentWorkspace`, `RagSandbox`, markdown parsers, suggested prompts.
9. **[BACKEND_CODE_REVIEW.md](BACKEND_CODE_REVIEW.md)** — Next.js API + FastAPI review, upload/timeout bugs, `1,872` LOC TS↔Python duplication.
10. **[SECURITY_DEEP_AUDIT.md](SECURITY_DEEP_AUDIT.md)** — OWASP Web + LLM Top 10, `SEC-01`–`SEC-19`, verified strong controls.
11. **[DATABASE_AND_TENANT_ISOLATION.md](DATABASE_AND_TENANT_ISOLATION.md)** — Split tenancy (`rag_workspaces` vs `workspaces`), Firestore rules/backups/tx gaps, Redis namespaces.
12. **[PERFORMANCE_AND_LOAD_TEST_REPORT.md](PERFORMANCE_AND_LOAD_TEST_REPORT.md)** — Measured local benchmarks, Redis RTT waterfall, retry multiplication, bundle analysis.
13. **[EDGE_CASE_TEST_MATRIX.md](EDGE_CASE_TEST_MATRIX.md)** — Edge-case & failure matrix with honest coverage/untested flags.
14. **[DEPENDENCY_AND_INFRASTRUCTURE_AUDIT.md](DEPENDENCY_AND_INFRASTRUCTURE_AUDIT.md)** — `npm audit` (`0`), `pip-audit` (`1` ignored exception), Dependabot (`103` on `main`), CI `#41`, Cloud Run, Vercel, Firestore.
15. **[CONCEPT_COVERAGE_160_VERIFICATION.md](CONCEPT_COVERAGE_160_VERIFICATION.md)** — Programmatic 160-concept SSOT (`35 / 61 / 11 / 3 / 47 / 3`).
16. **[PRIORITIZED_REMEDIATION_PLAN.md](PRIORITIZED_REMEDIATION_PLAN.md)** — 4-sprint ₹0 remediation roadmap (~6.5 days total).
17. **[FINAL_RELEASE_RECOMMENDATION.md](FINAL_RELEASE_RECOMMENDATION.md)** — Release-gate blockers & path to `GO`.

---

## 2. Executive Summary — Top 10 Findings Across Entire Platform

| Priority | Finding                                                                                                                                                               | Primary Impact                                                                                                         |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| **P0**   | **Fabricated agency metrics & guarantees** in `src/content/servicePages.ts`, `faq/page.tsx:55`, `individual.ts` (`50+ Apps`, `4.8★`, `300% organic`, `100% ATS pass`) | Violates `GEMINI.md` integrity rules; contradicts `2 Verified Live Client Sites`.                                      |
| **P0**   | **Split multi-tenant data model** (`rag_workspaces` vs enterprise `workspaces` vs IndexedDB)                                                                          | No team RBAC, org scoping, or audit trail on Cloud RAG.                                                                |
| **P1**   | **`SEC-01` / `SEC-02` HITL defects (`F-03-A/B`)**                                                                                                                     | Consume-before-validate destroys checkpoints; `dryRunNoLlm` flip & unchecked `payloadHash`; `viewer` can execute runs. |
| **P1**   | **`SEC-03` Workspace RBAC bypass & TOCTOU**                                                                                                                           | Peer admin can demote another admin to `viewer` then delete; actor role not re-read in transaction.                    |
| **P1**   | **`SEC-04` Workflow `loop`/`transform` OOM DoS**                                                                                                                      | Single request with `{{prev}}` × 62 × 5 loops expands to ~4.7 GB heap crash.                                           |
| **P1**   | **`SEC-06` Regex HTML sanitizer bypasses (TS & Python)**                                                                                                              | `<svg/onload>` & `window['fe'+'tch']` bypasses (mitigated by `sandbox="allow-scripts"` only).                          |
| **P1**   | **Gemini aggregate `500` vs embedding `1,500 RPD` cap**                                                                                                               | ~19 embedding batches trip `92%` maintenance mode and kill ALL Gemini features.                                        |
| **P1**   | **`16/17` outbound paths skip `reserveModelCall()`** & `gpt-oss-120b` serves guest chat                                                                               | Bypasses per-model TPD/TPM/RPM budgets & burns scarce `120b` quota.                                                    |
| **P1**   | **Missing `!part.thought` (7 Gemini routes), `evalRunner` `nDCG` inflation, citation mismatch**                                                                       | Risks CoT leakage, fake `100%` eval metrics, false `"Review Needed"` warnings.                                         |
| **P1**   | **`AskAIWidget` overlaps `/workspace/*`, `DemoPreview` hides mobile errors, `PlaygroundView:207` `₹0`**                                                               | Broken mobile UX, obscured controls, misleading cost telemetry.                                                        |

---

## 3. Evidence-Based Quality Scorecard (0–5 Rubric, No Inflated Percentages)

_Rubric: **5** = production-hardened & live-verified · **4** = strong code + automated tests, minor gaps · **3** = functional with real P2 gaps or unverified live · **2** = meaningful P1 defects · **1** = missing/broken/P0 defect · **N/A** = intentionally simulated/unverified under ₹0._

| Dimension                               |   Score   | Evidence Basis                                                                                                                                         |
| --------------------------------------- | :-------: | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Architecture & Modularity               | **3.5/5** | Clean layering & FastAPI separation, offset by 42 files >350 LOC & `1,872` LOC TS↔Python duplication.                                                  |
| Frontend Code Quality                   | **3.0/5** | Strict TS/ESLint/Prettier pass; 4 duplicate markdown parsers, only 1 `next/dynamic`, 3 unused deps.                                                    |
| Backend Code Quality                    | **3.0/5** | Strong FastAPI async/SSRF/magic-bytes; inconsistent error envelopes, pre-cap uploads, uncancelled error bodies.                                        |
| Functional Completeness                 | **3.0/5** | Broad working toolset; unconfigurable Workflow Studio nodes, disconnected `rag_workspaces`, 3 duplicate agent templates.                               |
| AI Agent Functionality                  | **3.0/5** | Deterministic tools & compaction work well; `SEC-01/02`, `loop` OOM, 1-hop skip, no native tool-calling loop.                                          |
| AI Output Quality & Honesty             | **2.5/5** | Strong `claimEvidence`; missing `!part.thought` (7 sites), ungrounded `brand-snapshot`, missing no-fabrication prompts, `Verified Output` badge bug.   |
| RAG Quality                             | **2.5/5** | Good local hybrid BM25+vector+RRF; cloud is vector-only, split tenancy, `nDCG` inflation, child-vs-parent citation bug.                                |
| Model Selection & Token Efficiency      | **2.5/5** | Great `77.3%` compaction & 6h FAQ cache; `120b` on guest chat, 16/17 skip `reserveModelCall`, full KB resent every turn.                               |
| Performance & Load Management           | **3.0/5** | 50-conc in-process `0` errors (`4.28 ms` p50); 5–6 serial Redis RTTs, waterfall-only routing, `21×` retry multiplication.                              |
| Reliability                             | **3.0/5** | Atomic Redis Lua, `DELETE_PROTECTION_ENABLED`, CI `#41` 3/3 green; 10 routes skip cooldowns, `0` scheduled backups.                                    |
| Security & Multi-Tenant Isolation       | **2.5/5** | Strong SSRF/rules/sandbox/CI gates; `SEC-01`–`SEC-07` & split RAG tenancy prevent `GO`.                                                                |
| Database Integrity                      | **3.0/5** | `6/6` indexes `READY`, hash-chained audits; non-atomic `createWorkspaceWithOrg` audit, `deletion.ts` orphans, `F-12` gaps.                             |
| UI/UX, Chat & Mobile                    | **2.5/5** | Strong Aurora Porcelain homepage & services; blue legacy chat, iOS `<16px`, FABs on `/workspace/*`, hidden mobile errors.                              |
| Accessibility                           | **3.0/5** | Single `<main>`, skip link, Escape focus restore, dark-mode fixes in `06c1927`; lacks automated axe check.                                             |
| Test Completeness                       | **3.5/5** | `29` Vitest + `38` pytest + `23` E2E + Redis `2/2` + Firestore `4/4` CI green; lacks authenticated multi-role E2E & `rag_*` emulator tests.            |
| Deployment & Zero-Cost Readiness        | **3.0/5** | `0` npm vulns, blocking `pip-audit`, `freeTier: true` DB; `CLOUDFLARE_*` missing on Prod Vercel, `1` Code Scanning alert, unverified provider billing. |
| Content Integrity & Business Usefulness | **2.0/5** | Strong practical tools; **P0 fabricated metrics** in `servicePages.ts`/`faq/page.tsx` must be removed immediately.                                     |

_Limitations: Live LLM outputs, authenticated multi-role staging flows, provider billing dashboards, and the `1` open GitHub Code Scanning alert were not executed/accessible from this environment._

---

## 4. Post-Remediation Status Addendum (after `4c40a67` + follow-up)

- **Closed in `4c40a67`:** Fabricated metrics (`servicePages.ts`, `faq/page.tsx`, `individual.ts`), `SEC-01`–`SEC-07`, `SEC-09`, `extractGeminiText` (`!part.thought` across Gemini routes), `openrouter/free` `trainsOnData: true` fail-closed confidential guard, guest chat routed to `gpt-oss-20b`, expanded `piiGuard.ts`, HTML sanitizer hardening, unused deps removed (`@tailwindcss/forms`, `clsx`, `tailwindcss-animate`), chat/studio UX fixes (`AskAIWidget` hidden on `/workspace/*`, mobile error banner, citation fix, removed hardcoded `₹0`), synced 5 stale docs.
- **Closed in follow-up commit:**
  - `src/data/services/webAndApps.ts:263`: replaced leftover `'Bank-Grade Security: Native encryption.'` with factual transport-security wording.
  - Backward-compatible **`rag_workspaces` ↔ enterprise `workspaces` bridge**: optional `enterpriseWorkspaceId` + server-derived `orgId` on `rag_workspaces` (`firestoreVectorStore.ts`, `rag-workspaces/route.ts`, `rag-sync/route.ts`), RBAC enforcement (`404` non-member, `403` `viewer` on create/rename/sync/delete, `403` re-link attempt), tamper-evident audit logging via `appendWorkspaceAuditLog()`, and regression tests in `tests/rag-enterprise-bridge.test.ts` (personal single-user `rag_workspaces` remain unchanged).
- **Remaining Operator-Only Checks (before merging `staging` → `main`):**
  1. Confirm GitHub Actions CI is 3/3 green on the latest `staging` commit.
  2. Copy `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_AI_API_TOKEN` to Vercel **Production** (currently Preview-only).
  3. Review the `1` open GitHub Code scanning alert + Groq/Gemini/OpenRouter/Cloudflare billing consoles (and optional GCP budget alert on `astras-ai-main`).
  4. Run a quick signed-in multi-role staging smoke test.
