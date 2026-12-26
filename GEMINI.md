---
description: Permanent architecture, folder structure, security, SEO, and coding standards for Astras AI (Next.js 16 + FastAPI).
---

# Astras AI — Engineering & Architecture Standards

Maintain world-class architecture, clean folder boundaries, and consistent code quality across every change in this repository. Never add new monolith files or duplicate existing logic.

## 1. Target Folder Structure & Layer Boundaries

### Frontend / Next.js (`src/` at repo root)
- `src/app/` — **Thin route shells only** (routing, `metadata`, `BreadcrumbJsonLd`, page composition). Keep pages and API route handlers focused and concise (`~50–150` lines); move business logic into `src/lib/` and copy into `src/data/` or `src/content/`.
- `src/components/layout/` — Global chrome (`Navbar`, `Footer`, `AppProviders`, `Background3D`).
- `src/components/ui/` — Reusable primitives (`Breadcrumb`, buttons, badges, alerts, cards).
- `src/components/seo/` — Structured data components (`JsonLd`, `BreadcrumbJsonLd`).
- `src/components/features/<domain>/` — Feature modules grouped by domain (`chat/`, `demo/`, `pricing/`, `home/`).
- `src/content/` — Structured editorial/marketing copy (blog posts, service details, legal text; prefer typed data or MDX over inline JSX strings).
- `src/data/` — Pure typed constants and single-source-of-truth config (`siteData.ts`, `pricingData.ts`). **Do not mix React JSX icons/components into `src/data/`.**
- `src/lib/<domain>/` — Reusable server/client logic (`security/`, `ai/`, `demo/`, `seo/`).
- `src/types/` — Shared TypeScript interfaces and schema types.
- `tests/` — Automated unit (`vitest`) and E2E (`playwright`) tests as added.

### Python Microservice (`backend/`)
- `backend/app/main.py` — App factory, CORS, router registration only.
- `backend/app/core/` — Config, env validation, auth/internal-secret helpers, rate limiting.
- `backend/app/schemas/` — Pydantic request/response models.
- `backend/app/routers/` — Thin HTTP controllers (`health.py`, `demo.py`, etc.).
- `backend/app/services/` — Isolated business logic (`url_safety.py`, `scraper.py`, `prompt.py`, `llm_providers.py`).
- `backend/tests/` — `pytest` test suite (SSRF guards, HTML extraction, validation).

*(When modifying legacy flat files, gradually move/split touched logic toward this structure without breaking route URLs or existing behavior.)*

## 2. File Size, Modularity & DRY Rules
- Keep files cohesive and readable (target `<= 250–300` lines; split whenever a file holds multiple distinct responsibilities such as data + UI + API calls + parsers).
- **Single source of truth**:
  - Centralize brand info, `SOCIAL_LINKS`, founder details, and GBP URL in `src/data/siteData.ts`.
  - Keep pricing tiers, USD conversion rate, and add-ons aligned across `/pricing`, JSON-LD (`OfferCatalog`), blog posts, and `src/lib/ai.ts`.
  - Centralize HTTP security helpers (`Origin` allowlist, body-size checks, rate-limit pruning, `Retry-After`) instead of copy-pasting them across API routes.
  - Use `src/lib/pageSeo.ts` for consistent route metadata where applicable.
  - Keep prompt rules, preview interceptor scripts, and SSRF policies aligned across Next.js and FastAPI.

## 3. Code Quality & Language Standards
- **TypeScript**: Prefer strict typing (no new `any`, explicit props/return types, target strict mode `strict: true` and `ES2022`). Always use `Array.from()` or standard iteration compatible with the active `tsconfig.json`.
- **Next.js 16 / React 19**:
  - Dynamic route `params` are `Promise<...>` and must be awaited.
  - Do not use `export const runtime = 'edge'` for `opengraph-image.tsx` (Node static rendering preferred).
  - Run ESLint 9 flat config (`eslint .` via `npm run lint`), not `next lint`.
- **Python**: Include `from __future__ import annotations`, full type hints, Pydantic validation, clean async `httpx` clients with timeouts, and keep Python 3.9+ / 3.12+ compatibility.
- **Formatting & Tooling**: Follow existing formatting consistently; prefer pinned versions and concise, readable functions with minimal nesting.
- **Dependencies**: Do not install unused or bloated packages, and do not perform breaking major-version upgrades without explicit user approval.

## 4. Security, Privacy & Reliability Invariants
- Never print, echo, log, or commit secret values from `.env.local` or `backend/.env`. Keep all AI keys strictly server-side.
- Validate and sanitize every external input (length limits, strict regexes for hex colors, `http(s)` URL checks).
- Enforce `Origin` allowlists, payload caps, upstream `AbortSignal.timeout(...)` / `httpx` timeouts, and rate-limit cooldowns with `Retry-After` headers.
- Any server-side URL fetching must retain strict SSRF checks (DNS resolution blocking localhost/private/link-local/metadata IPv4 & IPv6, manual redirect re-validation, response size cap, content-type check).
- Keep `<iframe srcDoc={...} sandbox="allow-scripts">` strictly **without** `allow-same-origin`.
- Scope relaxed CSP rules strictly to routes that need them (e.g., `/demo-preview` only for Tailwind CDN & Google Fonts); never weaken the global CSP unnecessarily.
- Never leak stack traces, internal URLs, or provider error payloads to clients.

## 5. UI, Accessibility & SEO Standards
- **Theme**: Maintain **Aurora Porcelain / Teal Architectural Glass** (`#EFF5F7` canvas, `rgba(255,255,255,0.78)` glass surface, `#EDF4F6` surface-2, `#07212B` ink, `#0C7C92` / `#18C4D8` teal accents, matching `src/styles/globals.css`). Never regress to unrequested dark-neon styles; add dark-mode tokens intentionally via CSS variables when requested.
- **Tailwind v3**: Never use unbracketed non-standard opacity suffixes (e.g., `/12`, `/68`, `/98`); use standard steps (`/10`, `/15`, `/70`, `/95`) or bracketed values (`/[0.12]`).
- **Accessibility**: Exactly **one** `<main>` landmark per page (owned by `src/app/layout.tsx` — pages use `<div>`). Maintain WCAG AA contrast (`>= 4.5:1`), skip-to-content link, keyboard `Escape` support, ARIA roles/attributes (`role="dialog"`, `aria-expanded`, `aria-controls`), and `<MotionConfig reducedMotion="user">`.
- **SEO**: Single clean `| Astras AI` suffix (concise `<title>`), route-specific `canonical` (no root bleed), `hreflang` only where alternate URLs exist, explicit dynamic `/opengraph-image` metadata, `BreadcrumbJsonLd` + appropriate schema, no `noindex` pages in `sitemap.ts`, and never block `/_next/` in `robots.ts`.
- **Integrity**: Never fabricate client metrics, testimonials, reviews, ratings, founder credentials, or awards.

## 6. Verification Checklist (Every Meaningful Change)
1. Typecheck (`npx tsc --noEmit`) and lint (`npm run lint`) must pass with `0` errors.
2. Check no secrets leaked into client components or logs, and `<main>` count remains `1`.
3. Build (`npm run build`) after structural, config, or routing changes.
4. Smoke-test changed routes, headers/CSP, and API endpoints live (including failure/guard paths like `400`, `403`, `429`, SSRF).
5. When refactoring `backend/`, verify `/health`, validation, SSRF blocks, and endpoints with `uvicorn` / `pytest`.
