# Astras AI

[![CI](https://github.com/varadaraju17/astrasai-website/actions/workflows/ci.yml/badge.svg?branch=staging)](https://github.com/varadaraju17/astrasai-website/actions/workflows/ci.yml)
[![CodeQL](https://github.com/varadaraju17/astrasai-website/actions/workflows/github-code-scanning/codeql/badge.svg)](https://github.com/varadaraju17/astrasai-website/security/code-scanning)

Production web platform and AI microservice for **Astras AI** (`https://astrasai.in`), built with **Next.js 16 (App Router, Turbopack)**, **React 19**, **Tailwind CSS 3**, **Firebase Auth & Firestore**, **Upstash Redis**, **Sentry**, and a layered **FastAPI** microservice on Google Cloud Run.

## Architecture

```text
├── src/
│   ├── app/                          # Thin Next.js App Router pages & API route handlers
│   │   └── api/                      # auth/, account/, admin/, ask/, contact/, demo/, generate-demo/, previews/
│   ├── components/
│   │   ├── layout/                   # Navbar, Footer, AppProviders, Background3D
│   │   ├── ui/                       # Reusable primitives (Breadcrumb, SpotlightCard)
│   │   ├── seo/                      # JsonLd, BreadcrumbJsonLd
│   │   └── features/                 # admin/, auth/, chat/, dashboard/, demo/, home/, pricing/, services/
│   ├── content/                      # Typed editorial & blog content
│   ├── data/                         # Pure TS single source of truth (siteData, pricingData, quotas, services/)
│   ├── lib/                          # ai/, auth/, cache/, demo/, firebase/, security/, seo/, system/
│   └── types/                        # Shared TypeScript interfaces
├── tests/                            # Vitest unit tests + Playwright E2E smoke suite (tests/e2e/)
├── shared/demo-prompt.json           # Canonical prompt & preview nav interceptor shared with FastAPI
├── backend/
│   ├── app/                          # core/, schemas/, routers/, services/, main.py
│   ├── tests/                        # pytest suite
│   ├── pyproject.toml                # Ruff + pytest config
│   ├── requirements.txt
│   └── Dockerfile                    # Cloud Run container image
├── firestore.rules                   # Firestore security rules (deployed via CI on main)
├── firebase.json                     # Firebase project config
├── vercel.json                       # Vercel config
└── .github/workflows/
    ├── ci.yml                        # tsc, eslint, vitest, audit, build, Playwright E2E, ruff, pytest
    ├── deploy-firestore.yml          # Auto-deploys firestore.rules on main changes
    └── deploy-backend.yml            # Auto-deploys backend/ to Cloud Run on main changes
```

## Key Features

- **Firebase Auth + HttpOnly Session Cookies** (Google OAuth & Email/Password) with Firestore-backed roles (`user`, `client`, `admin`) and daily tier quotas.
- **Live AI Website Demo Builder (`/demo-preview`)**: Free-tier Gemini Flash-Lite + OpenRouter fallback, client-side brand logo upload (auto-resized, zero tokens), zero-token **Fetch Info** auto-fill for public reference URLs, **Keep Original Copy** / **Rewrite & Modernize** mode, sandboxed `<iframe srcDoc sandbox="allow-scripts">` preview, Save to Cloud, and HTML export.
- **Interactive User Dashboard (`/dashboard`)**: Saved previews modal, daily quota tracking with reset countdown, activity log, profile management, and self-service deletion.
- **Admin Control Panel (`/admin`)**: User management, system toggles & maintenance mode, audit trail, and **per-generation token tracking** (`in / out / total`).
- **Cross-Service Security & Caching**: Upstash Redis rate limiting and `astras:cache:v1:*` caching shared across Next.js and FastAPI, strict DNS-pinned SSRF guards, route-scoped CSP (`/demo-preview` & `/dashboard`), Origin allowlisting (`VERCEL_URL`, `VERCEL_BRANCH_URL`, `VERCEL_PROJECT_PRODUCTION_URL`), and Sentry tunneling (`/sentry-tunnel`).

## Local Setup

### 1. Frontend / Next.js (Node 22)

```bash
cp .env.example .env.local
# Add AI keys, Firebase client & admin credentials, Upstash Redis, and optional EMAIL_USER / EMAIL_PASS
npm install
npm run dev
```

Open `http://localhost:3000`.

### 2. Optional FastAPI Microservice (Python 3.12)

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

- Health: `http://127.0.0.1:8000/health`
- Swagger UI: `http://127.0.0.1:8000/docs` in explicit development mode.
- Set `FASTAPI_URL` and matching `FASTAPI_SHARED_SECRET` values to delegate `/api/generate-demo` to FastAPI. Next.js can generate directly when the backend URL is unset.

## Verification & Testing

```bash
# Frontend
npx tsc --noEmit
npm run lint
node scripts/check-concepts.mjs
npm test
npm audit --omit=dev --audit-level=critical
npm run build
npm run test:e2e

# Backend
backend/.venv/bin/ruff check backend/app backend/tests
backend/.venv/bin/pytest backend/tests
```

## CI/CD & Deployment

- **Vercel Preview (`staging`)**: Every push to `staging` builds with `X-Robots-Tag: noindex, nofollow` and runs `ci.yml`.
- **Production (`main`)**: Protected by branch ruleset (PR required, force-push & deletion blocked). Merging `staging` → `main` triggers Vercel Production (`astrasai.in`), `deploy-firestore.yml` (when rules change), and `deploy-backend.yml` (when `backend/**` changes).
- **Required GitHub Actions Secrets**: `GCP_SA_KEY`, `GCP_PROJECT_ID`, and `CLOUD_RUN_REGION`.
- **Stabilization runbook**: See [operations](docs/OPERATIONS.md) for isolated validation, account and quota behavior, and rollback.
