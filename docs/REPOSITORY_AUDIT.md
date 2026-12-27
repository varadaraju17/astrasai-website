# Astras AI — Repository Audit (`staging`)

- **Audited commit:** `e6d1240` (`staging`), 31 commits ahead / 0 behind `main` (`fd839f1`), 300 files changed.
- **Scale:** 33 `page.tsx` routes, 38 `route.ts` API endpoints, 20 Vitest files (+ Sprint 1 test), 7 pytest files, 1 Playwright smoke spec.
- **Active theme:** **Aurora Porcelain / Teal Architectural Glass** (`#EFF5F7` canvas, `#07212B` ink, `#0C7C92` teal accent) in `src/styles/globals.css`. `GEMINI.md` has been updated from legacy dark Obsidian Sapphire to match.

## System Architecture

```mermaid
flowchart TB
  UI["Next.js 16 UI (33 pages)\nAurora Porcelain"] --> API["Vercel App Router (38 API routes)"]
  WA["WhatsApp Cloud API"] --> API
  API --> AUTH["Firebase Auth & Admin SDK"]
  API --> FS["Firestore (deny-by-default + 768d vector index)"]
  API --> RD["Upstash Redis / QStash"]
  API --> GW["Tiered Free-Only LLM Pool\nGroq / Gemini / OpenRouter / Cloudflare"]
  API --> PY["FastAPI Backend (Cloud Run)\nSSRF-pinned scraper, docs, parser, TTS"]
```

## Sprint 1 Remediations Applied

| ID      | Finding                                                                                                                           | Resolution                                                                                                                                                                                                    |
| ------- | --------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| SEC-01  | 114 files failed Prettier, skipping Vitest, `npm audit`, `build`, and Playwright on `staging`                                     | Formatted repository with `npm run format` and re-verified full suite locally.                                                                                                                                |
| REL-01  | `.github/workflows/deploy-firestore.yml` omitted `firestore.indexes.json`                                                         | Updated workflow to trigger on `firestore.indexes.json` and deploy `firestore:rules,firestore:indexes`.                                                                                                       |
| COST-01 | `providerBudget.ts` defaults (`groq: 1500`, `openrouter: 400`) exceeded free-tier RPD caps; no per-model TPD or paid lock         | Reconciled defaults (`gemini: 500`, `groq: 300` across 3 models, `openrouter: 50`, `cloudflare: 100`), added `MODEL_FREE_TIER_LIMITS`, `isFreeOnlyMode()`, `isApprovedFreeModel()`, and `reserveModelCall()`. |
| SEC-02  | `rag-widget-chat` reflected arbitrary `Origin` in `OPTIONS` and permitted open cross-origin calls when `allowedOrigins` was empty | Restricted `OPTIONS` to `SELF_ORIGINS` or explicit `?widgetId=` allowlist match; empty `allowedOrigins` in `POST` now permits only `SELF_ORIGINS` (or non-browser no-Origin requests).                        |
| DOC-01  | `GEMINI.md` listed Obsidian Sapphire instead of Aurora Porcelain                                                                  | Updated `GEMINI.md` Section 5 to Aurora Porcelain.                                                                                                                                                            |
| TOOL-01 | No shared tool contract for Agent Loop / MCP / Workflows                                                                          | Added `src/lib/agent/tools/` (`types.ts`, `zeroCostTools.ts`, `registry.ts`) wrapping 4 deterministic zero-token tools with Zod schemas, allowlists, auth, and HITL flags.                                    |

## Remaining Backlog (Post-Sprint 1)

- Live V2.2 staging acceptance checks remain `NO-GO` until verified against deployed Firebase, Upstash, Cloud Run, and Gmail.
- Single-user tenancy (`userId`) needs `orgId` + workspace RBAC (Phase 1).
- Oversized files to decompose incrementally: `backend/app/services/doc_builders.py` (777L), `src/app/api/agent/run/route.ts` (708L), `src/lib/agent/skills/ragEngine.ts` (582L), `src/lib/ai/responder.ts` (564L), `src/lib/security/rateLimit.ts` (543L), `src/lib/security/providerBudget.ts` (~600L).
- No dark-mode CSS token variant yet (`0` `dark:` classes).
- `blog/[slug]/page.tsx` renders static `post.contentHtml` via `dangerouslySetInnerHTML` (safe while strictly static editorial TS; sanitize if ever sourced from DB/CMS).
