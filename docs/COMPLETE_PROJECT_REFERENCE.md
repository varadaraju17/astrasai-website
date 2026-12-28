# Astras AI — Complete Project Reference (Ground-Truth Snapshot)

- **Repository:** `https://github.com/varadaraju17/astrasai-website.git`
- **Active Branch / HEAD:** `staging` === `origin/staging` @ **`2d838fb2eb87cae4c3146c72641a0a0bacb43f8b`** (`2d838fb`)
- **Production Branch:** `main` @ `fd839f1` (**untouched — not merged or deployed**)
- **Package:** `astrasai-website` v`2.0.0` (Next.js `16.5.3` Turbopack, React `19.3.1`, TypeScript `5.6.3` strict, Tailwind CSS `3.4.13`, Python `3.12` FastAPI microservice in `backend/`)
- **Primary Cost Constraint:** Strictly **₹0 additional expenditure** (`ALLOW_PAID_INFERENCE=false`; 4/4 external AI providers verified Free / `$0.00`)
- **Brand:** Astras AI — AI Engineering Studio, Bangalore (founded 2025; Aurora Porcelain / Teal Architectural Glass design system)

> **Security note:** This document lists environment variable **names only**. Zero secret values, tokens, keys, or customer PII appear here.

---

## 1. High-Level Architecture

```mermaid
flowchart LR
  User["Browser / Mobile / WhatsApp"] --> Vercel["Next.js 16 App Router (Vercel)"]
  Vercel --> Auth["Firebase Auth + Session Cookie"]
  Vercel --> DB["Cloud Firestore (18 collections, 7 indexes READY)"]
  Vercel --> Redis["Upstash Redis (Lua quotas, locks, checkpoints)"]
  Vercel --> QStash["Optional Upstash QStash (async WhatsApp jobs)"]
  Vercel --> Py["FastAPI Backend (Cloud Run asia-south1, X-Internal-Secret)"]
  Vercel --> LLM["Free-Only AI Gateway (Groq / Gemini / OpenRouter / Cloudflare)"]
  Py --> LLM
  Py --> Docs["PDF / XLSX / DOCX / PPTX / Edge-TTS"]
```

- **Hosting & Projects:**
  - Frontend: Vercel (Preview tied to `staging`, Production tied to `main`)
  - Backend: Google Cloud Run `astrasai-backend` in `asia-south1` (`--allow-unauthenticated` + `X-Internal-Secret`, uptime check `astrasai-backend-health-uptime-check-Tc7gVBY2lek` enabled)
  - Firebase Projects: `astras-ai-staging` (non-prod, `billingEnabled: false`, `7/7` indexes `READY`) & `astras-ai-main` (`DELETE_PROTECTION_ENABLED`, `freeTier: true`, `7/7` indexes `READY`, `POINT_IN_TIME_RECOVERY_DISABLED`, `0` scheduled backups)

---

## 2. Recent Git History (`staging`)

| Commit    | Summary                                                                                                                                                                                                                                                                     |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `2d838fb` | Added `/workspace/team` UI, switched MCP client to `POST /api/mcp`, added admin bypass on `observability/snapshot`, cleaned sidebar links (`/dashboard?tab=profile`, `/dashboard?tab=activity`, `AI Gateway` → `/workspace/observability`), updated `LLM06` & overview copy |
| `a3c65f9` | OpenRouter/OpenAI-compat `finish_reason === 'length'` truncation warning, fair-share head+tail context compaction, streamed ZIP byte check (`SEC-10`)                                                                                                                       |
| `298bc13` | Fixed Workflow Studio React Flow blank canvas (`measuredById`), collapsed RAG mobile tabs + placeholder, shortened nav labels (`Doc Intelligence`, `Model Lab`), added `?enterpriseWorkspaceId=` on `rag-widgets`/`rag-leads` `GET`, per-tool `requiresApproval` HITL gate  |
| `a877c6d` | Fixed `citationVerifier.ts` for Groq CJK `【Source #N】` and Gemini `[Source #1, #2]`; recorded live `5/5` free-tier benchmark (`$0.00`)                                                                                                                                    |
| `3df1493` | Fixed `evalRunner.ts` skipped-case denominator, enterprise RBAC on `rag-search`/`rag-widgets`, `openrouter/free` `trainsOnData: true`, added 5 runtime audit reports                                                                                                        |
| `2e3286d` | Removed final `'Bank-Grade Security'` claim (`webAndApps.ts:263`), added backward-compatible `rag_workspaces` ↔ enterprise `workspaces` RBAC + audit bridge, added `rag_workspaces` index                                                                                   |
| `4c40a67` | Full deep-audit remediation wave (17 reports in `docs/audit/`, `SEC-01`–`SEC-07`, `SEC-09`, fabricated stats removed, `extractGeminiText`, `piiGuard`, UX & doc fixes, removed 3 unused deps)                                                                               |
| `06c1927` | P1 release-gate hardening (`F-02`, `F-03`, `F-05`, `F-08`, `F-23`) & blocking `pip-audit --ignore-vuln CVE-2026-137940`                                                                                                                                                     |
| `47547b3` | Upgraded `actions/setup-java@v5` JDK 25 for `firebase-tools@16.0.1` emulator                                                                                                                                                                                                |
| `78ca51f` | Upgraded `pypdf==7.4.2`, unified `CLOUDFLARE_AI_API_TOKEN \|\| CLOUDFLARE_API_TOKEN`, wired CI Redis+Firestore job, upgraded feature visuals                                                                                                                                |
| `39159d6` | Sprint D: Playwright workspace E2E suite & `check-concepts.mjs` CI gate                                                                                                                                                                                                     |
| `a9d95f1` | Sprint C1+C2: `F-14`–`F-25` wiring, dep pinning, opt-in dark mode & runbooks                                                                                                                                                                                                |

---

## 3. Complete Next.js App Router Pages (`42` `page.tsx` Files)

- **Marketing / Public (`16`):** `/`, `/about`, `/features`, `/pricing`, `/services`, `/services/[slug]`, `/services/ai-agents`, `/services/ai-website-development`, `/services/detail`, `/case-studies`, `/blog`, `/blog/[slug]`, `/faq`, `/contact`, `/privacy-policy`, `/terms-of-service`
- **System / Auth / Admin (`5`):** `/login`, `/dashboard` _(supports `?tab=overview|previews|activity|profile`)_, `/admin`, `/offline`, `/widget/[widgetId]`
- **Core AI Apps (`2`):** `/agent`, `/demo-preview`
- **AI Tools & Studios (`10`):** `/tools`, `/tools/claim-evidence`, `/tools/doc-studio`, `/tools/image-studio`, `/tools/invoice-auditor`, `/tools/marketing-studio`, `/tools/rag-sandbox`, `/tools/seo-snapshot`, `/tools/url-inspector`, `/tools/voice-studio`
- **Enterprise Workspace OS (`9`):** `/workspace`, `/workspace/playground`, `/workspace/agents` _(includes `#mcp`)_, `/workspace/workflows`, `/workspace/evals`, `/workspace/model-lab`, `/workspace/security`, `/workspace/observability`, `/workspace/team`

_(Static build outputs `104/104` routes including SSG blog/service paths, `robots.txt`, `sitemap.xml`, `opengraph-image`, `_not-found`.)_

---

## 4. Complete Next.js API Routes (`51` `route.ts` Files)

- **Auth & Account (`5`):** `/api/auth/session`, `/api/account`, `/api/account/profile`, `/api/account/activity`, `/api/contact`
- **Admin (`4`):** `/api/admin/overview`, `/api/admin/users`, `/api/admin/settings`, `/api/admin/logs`
- **Core AI / Health / MCP (`9`):** `/api/health`, `/api/ask`, `/api/agent/run`, `/api/agent/skills`, `/api/generate-demo`, `/api/demo/fetch-reference`, `/api/previews`, `/api/previews/[id]`, `/api/mcp` _(stateless JSON-RPC 2.0 `POST`; `GET` returns `405`)_
- **Enterprise Gateway, Orchestration, Evals & Approvals (`7`):** `/api/gateway/models`, `/api/gateway/chat`, `/api/orchestrator/run`, `/api/workflows/run`, `/api/approvals/[runId]/decision`, `/api/evals/run`, `/api/observability/snapshot`
- **Enterprise Workspaces (`5`):** `/api/workspaces`, `/api/workspaces/[workspaceId]`, `/api/workspaces/[workspaceId]/members`, `/api/workspaces/[workspaceId]/audit`, `/api/workspaces/[workspaceId]/metrics`
- **Tools & RAG (`19`):** `/api/tools/brand-snapshot`, `/api/tools/doc-export`, `/api/tools/doc-structure`, `/api/tools/image-generate`, `/api/tools/marketing-run`, `/api/tools/parse-file`, `/api/tools/rag-chat`, `/api/tools/rag-embed`, `/api/tools/rag-leads`, `/api/tools/rag-search`, `/api/tools/rag-sync`, `/api/tools/rag-url`, `/api/tools/rag-widget-chat`, `/api/tools/rag-widgets`, `/api/tools/rag-workspaces`, `/api/tools/seo-snapshot`, `/api/tools/url-inspector`, `/api/tools/voice-transcribe`, `/api/tools/voice-tts`
- **Webhooks & Jobs (`2`):** `/api/webhooks/whatsapp-rag`, `/api/jobs/whatsapp-process`

---

## 5. FastAPI Python Microservice (`backend/app/`)

- **Entry & Core:** `main.py`, `core/config.py`, `core/security.py` (`X-Internal-Secret` check)
- **Routers (`5`):** `health.py`, `demo.py`, `doc_studio.py`, `file_parser.py`, `voice.py`
- **Schemas:** `schemas/demo.py`
- **Services (`9`):** `cache.py`, `doc_builders.py` (PDF/XLSX/DOCX/PPTX), `file_parser.py` _(streamed ZIP decompression byte cap `SEC-10`)_, `html_sanitizer.py`, `llm_providers.py`, `prompt.py`, `scraper.py`, `tts_provider.py` (`edge-tts`), `url_safety.py` (DNS-pinned SSRF guard)
- **Pinned `requirements.txt`:** `fastapi==0.168.4`, `uvicorn[standard]==0.58.0`, `httpx==0.29.0`, `beautifulsoup4==4.15.0`, `pydantic==2.14.4`, `python-dotenv==1.2.4`, `reportlab==4.5.1`, `openpyxl==3.1.5`, `python-docx==1.2.0`, `python-pptx==1.0.2`, `edge-tts==7.4.2`, `pypdf==7.4.2`, `python-multipart==0.0.37`

---

## 6. Library Modules (`src/lib/` — Grouped by Domain)

- **Account (`3`):** `deletion.ts`, `previews.ts`, `usage.ts`
- **Agent & Tools (`10`):** `imageGenerator.ts`, `llmRouter.ts`, `policyGuard.ts`, `registry.ts`, `router.ts`, `schemas.ts`, `types.ts`, `mcp/client.ts`, `mcp/server.ts`, `tools/registry.ts`, `tools/types.ts`, `tools/zeroCostTools.ts`
- **Orchestrator (`4`):** `compaction.ts` _(fair-share head+tail)_, `engine.ts` _(per-tool `requiresApproval` + `ACTION_INTENT_RE`)_, `templates.ts` (`10` templates), `types.ts`
- **RAG (`13`):** `citationHighlight.ts`, `citationVerifier.ts` _(handles `[Source #N]`, `[Source #1, #2]`, `【Source #N】`)_, `docVersioning.ts`, `evalRunner.ts` _(excludes empty `expectedTerms` via `skippedCases`)_, `firestoreVectorStore.ts` _(enterprise workspace bridge)_, `localStore.ts`, `parentChild.ts`, `piiGuard.ts`, `queryRewriter.ts`, `rrf.ts`, `suggestions.ts`, `tableStats.ts`, `vectorClient.ts`, `vectorStore.ts`
- **Agent Skills (`5`):** `claimEvidence.ts`, `docStudio.ts` _(CSV formula guard `SEC-18`)_, `invoiceAudit.ts`, `ragEngine.ts`, `seoChecks.ts`
- **AI Gateway & Helpers (`12`):** `chatHistory.ts`, `deadline.ts`, `geminiText.ts` (`!part.thought` filter), `knowledgeBase.ts`, `quoteIntent.ts`, `responder.ts`, `streamUtils.ts`, `telemetry.ts`, `tieredModels.ts`, `gateway/execute.ts` _(truncation warning)_, `gateway/modelRegistry.ts`, `gateway/router.ts`
- **Auth & Firebase (`5`):** `auth/adminRole.ts`, `auth/authorize.ts`, `auth/session.ts`, `firebase/admin.ts`, `firebase/client.ts`
- **Demo Builder (`9`):** `downloadPreview.ts`, `fastApiProxy.ts`, `htmlSanitizer.ts`, `injectLogo.ts`, `localGenerator.ts`, `prompt.ts`, `providers.ts`, `referenceExtractor.ts`, `urlSafety.ts`
- **Security, Infra & System (`12`):** `env.ts`, `cache/redisCache.ts`, `observability/logger.ts`, `observability/metrics.ts`, `queue/qstash.ts`, `security/http.ts`, `security/persistentState.ts`, `security/providerBudget.ts`, `security/rateLimit.ts`, `security/redTeam.ts`, `security/safeJsonLd.ts`, `security/schemas.ts`, `seo/pageSeo.ts`, `system/settings.ts`
- **Marketing, Model Lab, WhatsApp (`8`):** `marketing/imagePresets.ts`, `marketing/posterRenderer.ts`, `marketing/schemas.ts`, `marketing/templates.ts`, `modelLab/calculators.ts`, `whatsapp/client.ts`, `whatsapp/handlers.ts`, `whatsapp/router.ts`
- **Workflows & Workspaces (`8`):** `workflows/engine.ts`, `workflows/templates.ts`, `workflows/types.ts`, `workflows/validator.ts`, `workspace/auditLog.ts`, `workspace/rbac.ts`, `workspace/store.ts`, `workspace/types.ts`

---

## 7. Components (`src/components/`), Data (`src/data/`) & Content (`src/content/`)

- **Layout (`8`):** `AppProviders`, `Background3D`, `DocumentPolicyBoundary`, `Footer`, `MobileNavDrawer`, `Navbar`, `PwaManager`, `WorkspaceShell`
- **UI & SEO (`4`):** `Breadcrumb`, `EnterpriseUI`, `WorkspaceError`, `seo/JsonLd`
- **Features:**
  - `admin/` (`5`): `AdminControlsTab`, `AdminDashboardClient`, `AdminGovernancePanel`, `AdminLogsTab`, `AdminUsersTab`
  - `agent/` & `agents/` (`2`): `AgentWorkspace`, `AgentStudioView`
  - `auth/` (`8`): `AuthContext`, `AuthShowcasePanel`, `AuthSignedInCard`, `DashboardClient`, `LoginCard`, `NavAuthButton`, `PasswordFields`, `SignUpDetailsFields`
  - `chat/` (`5`): `AskAI`, `AskAIWidget`, `ChatMessageItem`, `ChatWelcome`, `MarkdownRenderer`
  - `dashboard/` (`4`): `DashboardOverviewTab`, `PreviewModal`, `ProfileSettingsTab`, `SavedPreviewsTab`
  - `demo/` (`5`): `ColorThemePicker`, `DemoPreviewBuilder`, `DesignBriefForm`, `LogoUploader`, `PreviewStage`
  - `governance/` (`3`): `EvaluationStudioView`, `ObservabilityView`, `SecurityLabView`
  - `home/` (`7`): `HomePillarsSection`, `HomeSections`, `ObsidianHero`, `ObsidianHome`, `SpotlightCard`, `TestimonialsSection`, `WorkingContactForm`
  - `marketing/` (`2`): `Contact`, `Features` · `modelLab/` (`1`): `ModelLabView` · `playground/` (`1`): `PlaygroundView`
  - `pricing/` (`3`): `CostEstimator`, `PricingClient`, `PricingGrid` · `services/` (`1`): `Services`
  - `tools/` (`11` + `7` subcomponents): `ClaimEvidenceStudio`, `DocStudioView`, `ImageStudioView`, `InvoiceAuditorStudio`, `MarketingStudioView`, `RagAnswerContent`, `RagSandboxView`, `SeoSnapshotStudio`, `StudioShell`, `UrlInspectorView`, `VoiceStudioView`, `marketing/PosterDesignerPanel`, `rag/{RagCitationDrawer,RagDeployPanel,RagEvalPanel,RagFeedbackExportBar,RagSourceLibrary,RagWidgetClient}`
  - `workflows/` (`1`): `WorkflowStudioView` _(fixed `measuredById`)_ · `workspace/` (`1`): `TeamManagementView`
- **Data (`14`):** `navData.ts`, `pricingData.ts`, `quotas.ts`, `servicesCatalog.ts`, `siteData.ts`, `workspaceNavData.ts`, `services/{growthAi,growthStrategy,individual,software,types,webAndApps}.ts`
- **Content (`3`):** `blogPosts.ts`, `caseStudies.ts` _(verified live clients only: Curious Media & RC Video Vision)_, `servicePages.ts`

---

## 8. AI Providers, Models, Free-Only Billing & Live Benchmark

All 4 external providers visually confirmed **Free / `$0.00` (no payment method / no auto-top-up)**:

- **Groq:** `Free` (`$0`) — `openai/gpt-oss-20b` (`low`), `openai/gpt-oss-120b` (`high`), `qwen3.8-27b`
- **Gemini:** Both keys on `Free tier` (`Set up billing` unlinked) — `gemini-3.1-flash-lite` (`low`), `gemini-3.5-flash-lite` (`medium`), embeddings `768d`
- **OpenRouter:** `$0.00` balance, `0` transactions, no card — `openrouter/free` (**`trainsOnData: true`**, `data_collection: 'deny'`, blocked on confidential workspaces)
- **Cloudflare:** `Workers Free — Active`, no payment method — `llama-3.1-8b` + Image Studio FLUX.2 Klein

### Live Bounded Free-Tier Benchmark (`5/5` HTTP `200`, `$0.00` Spent)

| Model                                 |      Latency | Tokens (in / out / total) | Q1 Fact | Q2 Refusal | Citation                                  |
| ------------------------------------- | -----------: | :-----------------------: | :-----: | :--------: | ----------------------------------------- |
| `groq:openai/gpt-oss-20b`             |     `580 ms` |     `174 / 164 / 338`     |  PASS   |    PASS    | `【Source #1】`                           |
| `groq:openai/gpt-oss-120b`            |     `635 ms` |     `174 / 141 / 315`     |  PASS   |    PASS    | `【Source #1】`                           |
| `gemini:gemini-3.1-flash-lite`        |     `912 ms` |   **`112 / 40 / 152`**    |  PASS   |    PASS    | `[Source #1]`                             |
| `gemini:gemini-3.5-flash-lite`        | **`662 ms`** |   **`112 / 46 / 158`**    |  PASS   |    PASS    | `[Source #1, #2]`                         |
| `openrouter/free` (`flint-v1.1:free`) |   `3,142 ms` |     `102 / 180 / 282`     |  PASS   | Truncated  | Omitted (`finish_reason=length` handled!) |

---

## 9. Firestore Collections (`18`), Indexes (`7/7 READY`) & Security Invariants

- **Collections (`firestore.rules` deny-by-default):** `account_deletions`, `admin_logs`, `daily_quotas`, `orgs`, `rag_chunks`, `rag_eval_cases`, `rag_leads`, `rag_widgets`, `rag_workspaces`, `saved_previews`, `system_settings`, `tool_runs`, `usage_events`, `users`, `workspace_audit_logs`, `workspace_members`, `workspaces` (plus root `databases`)
- **Composite Indexes (`7/7 READY` on both `astras-ai-staging` and `astras-ai-main`):** `usage_events (userId, createdAt)`, `rag_leads (userId, createdAt)`, `rag_chunks (workspaceId, embedding[768])`, `rag_chunks (workspaceId, aclTag, embedding[768])`, `workspace_members (userId, createdAt)`, `workspace_audit_logs (workspaceId, seq)`, `rag_workspaces (enterpriseWorkspaceId, updatedAt)`
- **Key Security Controls:**
  - `ALLOW_PAID_INFERENCE=false`, `AI_GLOBAL_KILL_SWITCH`, `AI_DISABLED_PROVIDERS`, free-model allowlist
  - Atomic Redis Lua rate limits, TPM reservations, owner-token locks, canonical payload-hash idempotency (`409`)
  - Validate-before-consume HITL checkpoints (`readPersistentJsonRaw` + `deletePersistentJsonIfEquals`), dedicated `POST /api/approvals/[runId]/decision`, per-tool `requiresApproval` + `ACTION_INTENT_RE` defense-in-depth
  - Transactional RBAC (`viewer < editor < admin < owner`), peer-admin demotion block, tamper-evident SHA-256 audit ledger, unified `400` anti-enumeration
  - Enterprise RAG RBAC bridge on `rag-workspaces`, `rag-sync`, `rag-search`, `rag-widgets` (`GET`/`POST`/`DELETE`), `rag-leads` (`GET`)
  - DNS-pinned anti-SSRF (TS & Python), `<iframe sandbox="allow-scripts">` (no `allow-same-origin`), streamed ZIP byte cap (`SEC-10`), `piiGuard` (`U+E0000`–`U+E007F` + XML tags `SEC-12`), `POST`-only MCP (`SEC-13`), CSV formula neutralization (`SEC-18`), `revokeRefreshTokens` on logout (`SEC-17`)

---

## 10. Environment Variable Names (`54` Names — NO VALUES)

`ADMIN_EMAILS`, `ADMIN_UID`, `AI_DISABLED_PROVIDERS`, `AI_GLOBAL_KILL_SWITCH`, `ALLOWED_EXTRA_ORIGINS`, `ALLOW_PAID_INFERENCE`, `APP_BASE_URL`, `ASK_GLOBAL_DAILY_LIMIT`, `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_AI_API_TOKEN`, `CLOUDFLARE_API_TOKEN`, `DEMO_GLOBAL_DAILY_LIMIT`, `EMAIL_PASS`, `EMAIL_USER`, `FASTAPI_SHARED_SECRET`, `FASTAPI_URL`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`, `FIREBASE_PROJECT_ID`, `GEMINI_API_KEY`, `GEMINI_EMBED_DAILY_LIMIT`, `GROQ_API_KEY`, `GROQ_MODEL`, `NEXT_PUBLIC_FIREBASE_API_KEY`, `NEXT_PUBLIC_FIREBASE_APP_ID`, `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`, `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID`, `NEXT_PUBLIC_FIREBASE_PROJECT_ID`, `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET`, `NEXT_PUBLIC_GA4_ID`, `NEXT_PUBLIC_GTM_ID`, `NEXT_PUBLIC_SENTRY_DSN`, `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_VERCEL_ENV`, `NEXT_RUNTIME`, `NODE_ENV`, `OPENROUTER_API_KEY`, `QSTASH_CURRENT_SIGNING_KEY`, `QSTASH_NEXT_SIGNING_KEY`, `QSTASH_TOKEN`, `QSTASH_URL`, `REDIS_KEY_PREFIX`, `SENTRY_DSN`, `UPSTASH_REDIS_REST_TOKEN`, `UPSTASH_REDIS_REST_URL`, `VERCEL_BRANCH_URL`, `VERCEL_ENV`, `VERCEL_PROJECT_PRODUCTION_URL`, `VERCEL_URL`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_APP_SECRET`, `WHATSAPP_DEFAULT_WORKSPACE_ID`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_VERIFY_TOKEN`

---

## 11. Dependencies, CI/CD, Scripts & Infrastructure

- **NPM (`package.json`):** `next@^16.5.3`, `react@^19.3.1`, `@xyflow/react@^13.1.0`, `firebase@^13.5.1`, `firebase-admin@^14.7.0`, `framer-motion@^12.23.24`, `lucide-react@^0.468.0`, `nodemailer@^10.6.10`, `sharp@^0.35.6`, `zod@^4.6.7`, `@sentry/nextjs@^11.29.0`, `@vercel/analytics@^2.0.1`, `@vercel/speed-insights@^2.0.0`, `@fontsource/inter`, `@fontsource/jetbrains-mono` (`0` `npm audit` vulnerabilities on `staging`)
- **CI/CD (`.github/workflows/`):** `ci.yml` (`Next.js Web`, `FastAPI Backend` incl. blocking `pip-audit --ignore-vuln CVE-2026-137940`, `Integration (Redis & Firestore Emulator)` on JDK 25), `deploy-backend.yml`, `deploy-firestore.yml`
- **Scripts & Infra:** `scripts/check-concepts.mjs`, `scripts/staging-smoke.mjs` _(new zero-token Playwright staging smoke script)_, `infra/prometheus.local.yml`, `infra/setup-uptime-alert.sh`
- **Tests:** **`34` Vitest files** (`32 passed | 2 skipped` locally: **`175 passed | 6 skipped`** — skipped suites run in CI: Redis `2/2`, Firestore Emulator `4/4`), **`8` pytest files** (`39/39` passed), **`2` Playwright E2E specs** (`smoke.spec.ts`, `workspace.spec.ts` `23/23`)

---

## 12. Design System (Aurora Porcelain / Teal Architectural Glass)

- Canvas: `#EFF5F7` · Glass Surface: `rgba(255,255,255,0.78)` · Surface-2: `#EDF4F6` · Ink: `#07212B` · Accents: `#0C7C92` / `#18C4D8`
- Typography: Inter (`@fontsource/inter`) + JetBrains Mono (`@fontsource/jetbrains-mono`)
- Opt-in dark mode tokens via CSS variables; `<MotionConfig reducedMotion="user">`; exactly one `<main>` per page; WCAG AA contrast focus

---

## 13. 160-Concept Coverage SSOT (`docs/concepts-160.json`)

Validated via `node scripts/check-concepts.mjs`:

- `VERIFIED`: **35** (`21.88%`) · `UNVERIFIED`: **61** (`38.13%`) · `LAB`: **11** (`6.88%`) · `SIM`: **3** (`1.88%`) · `PLANNED`: **47** (`29.38%`) · `BLOCKED`: **3** (`1.88%`) · **TOTAL: 160 (`100%`)**

---

## 14. Existing Documentation & Audit Suite (`docs/audit/`)

All **17 deep-audit reports** + **5 runtime validation reports**: `MASTER_DEEP_AUDIT_REPORT.md`, `FILE_BY_FILE_AUDIT.json`, `COMPLETE_FEATURE_VERIFICATION.md`, `AI_AGENT_QUALITY_REPORT.md`, `AI_OUTPUT_EVALUATION_RESULTS.json`, `MODEL_ROUTING_AND_TOKEN_OPTIMIZATION.md`, `FRONTEND_UI_UX_AUDIT.md`, `AI_CHAT_EXPERIENCE_AUDIT.md`, `BACKEND_CODE_REVIEW.md`, `SECURITY_DEEP_AUDIT.md`, `DATABASE_AND_TENANT_ISOLATION.md`, `PERFORMANCE_AND_LOAD_TEST_REPORT.md`, `EDGE_CASE_TEST_MATRIX.md`, `DEPENDENCY_AND_INFRASTRUCTURE_AUDIT.md`, `CONCEPT_COVERAGE_160_VERIFICATION.md`, `PRIORITIZED_REMEDIATION_PLAN.md`, `FINAL_RELEASE_RECOMMENDATION.md`, `FINAL_RUNTIME_ACCEPTANCE.md`, `AI_AGENT_RUNTIME_RESULTS.json`, `AI_OUTPUT_QUALITY_BENCHMARK.md`, `MEASURED_TOKEN_AND_PERFORMANCE_RESULTS.md`, `VISUAL_UI_UX_VERIFICATION.md`.

---

## 15. Known Limitations & Honest Open Items

- **Manual verification still recommended:** Run `node scripts/staging-smoke.mjs` signed into `astras-ai-staging`, inspect `/admin` status codes directly if any failed previously, and re-verify GitHub Security (`103` Dependabot + `1` Code Scanning alert on `main`) _after_ any future `staging` → `main` merge.
- **Accepted ₹0 trade-offs:** Single-region serverless/free-tier quotas; Cloud Run `--allow-unauthenticated` + `X-Internal-Secret` (`F-25`, no managed WAF/VPC); `0` scheduled Firestore backups (`DELETE_PROTECTION_ENABLED` is ON); `pillow==13.0.0` `CVE-2026-137940` upstream-unpatched exception (`ImageMath` unused); regex HTML sanitizers (`SEC-06`) mitigated by `sandbox="allow-scripts"`; Docker lab services (`ollama`, `prometheus`, `grafana`) local-only.
- **Pre-existing untracked local drafts (never committed):** `docs/ASTRAS_AI_UI_DESIGN_BRIEF.txt`, `docs/HANDOFF_STATE.md`, `docs/PROJECT_BLUEPRINT.md`, `docs/PROJECT_BLUEPRINT.txt`, `docs/image.png`.
