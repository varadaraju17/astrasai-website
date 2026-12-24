# Astras AI

Production web platform and AI microservice for **Astras AI** (`https://astrasai.in`), built with **Next.js 16 (App Router, Turbopack)**, **React 19**, **Tailwind CSS 3**, and an optional layered **FastAPI** backend.

## Architecture

```text
├── src/
│   ├── app/                  # Thin Next.js App Router pages & API route handlers
│   ├── components/
│   │   ├── layout/           # Navbar, Footer, AppProviders, Background3D
│   │   ├── ui/               # Reusable primitives (Breadcrumb)
│   │   ├── seo/              # JsonLd, BreadcrumbJsonLd
│   │   └── features/         # chat/, demo/, pricing/, home/, services/, marketing/
│   ├── content/              # Typed editorial & service catalog content
│   ├── data/                 # Pure constants & single source of truth (siteData, pricingData)
│   ├── lib/                  # security/, ai/, demo/, seo/
│   └── types/                # Shared TypeScript interfaces
├── tests/                    # Vitest unit tests
├── backend/
│   ├── app/                  # core/, schemas/, routers/, services/, main.py
│   ├── tests/                # pytest suite
│   ├── pyproject.toml        # Ruff + pytest config
│   ├── requirements.txt
│   └── Dockerfile
└── .github/workflows/ci.yml  # Web + Python CI pipeline
```

## Local Setup

### 1. Frontend / Next.js
```bash
cp .env.example .env.local
# Add GROQ_API_KEY, GEMINI_API_KEY, and optional OPENROUTER_API_KEY / EMAIL_USER / EMAIL_PASS
npm install
npm run dev
```
Open `http://localhost:3000` (Live AI Website Preview: `/demo-preview`).

### 2. Optional FastAPI Microservice
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```
- Health: `http://127.0.0.1:8000/health`
- Swagger UI: `http://127.0.0.1:8000/docs`
- Set `FASTAPI_URL=http://127.0.0.1:8000` (and optional `FASTAPI_SHARED_SECRET`) in `.env.local` to delegate `/api/generate-demo` to FastAPI; when unset, Next.js runs standalone.

## Scripts & Verification

```bash
# Frontend
npx tsc --noEmit
npm run lint
npm test
npm run format:check
npm run build

# Backend
backend/.venv/bin/ruff check backend/app backend/tests
backend/.venv/bin/pytest backend/tests
```

## Production Ops Hooks (Optional)
- **Distributed rate limiting**: Set `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` to switch rate limiting from pruned in-memory fallback to Upstash Redis REST.
- **Error monitoring**: Set `NEXT_PUBLIC_SENTRY_DSN` / `SENTRY_DSN` once you connect a Sentry project.
- **Analytics**: Set `NEXT_PUBLIC_GTM_ID` / `NEXT_PUBLIC_GA4_ID` (loaded only in production).
