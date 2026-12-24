# Astras AI — FastAPI Microservice

Optional Python/FastAPI backend service for Astras AI (ready for **Google Cloud Run**, **Railway**, **Render**, **Fly.io**, or **Vercel Python**).

## Endpoints
- `GET /health` — Service health & configured provider flags (never exposes secret values).
- `GET /docs` — Interactive Swagger UI documentation.
- `POST /api/v1/extract-site` — SSRF-safe public HTML extractor (title, meta description, nav links, headings, hex color hints, body excerpt).
- `POST /api/v1/generate-demo` — Live AI Website Design Preview generator (free-tier Gemini `gemini-3.5-flash-lite` → `gemini-3.1-flash-lite` → OpenRouter `openrouter/free` fallback) with safe in-preview anchor/form interceptor.

## Local Setup
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```
*(By default `main.py` loads `backend/.env` if present, and falls back to reading `../.env.local` for local dev convenience.)*

## Connecting Next.js to FastAPI
In your Next.js `.env.local` or Vercel environment variables, add:
```dotenv
FASTAPI_URL=https://your-fastapi-service-url
FASTAPI_SHARED_SECRET=same-secret-configured-on-fastapi
```
When `FASTAPI_URL` is unset, `src/app/api/generate-demo/route.ts` handles generation directly in Node.js with zero breakage.
