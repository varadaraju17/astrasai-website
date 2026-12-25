# Astras AI — FastAPI Microservice

Optional Python/FastAPI backend service for Astras AI (ready for **Google Cloud Run**, **Railway**, **Render**, **Fly.io**, or **Vercel Python**).

## Endpoints
- `GET /health` — Service health & configured provider flags (`gemini`, `openrouter`, `authProtected`; never exposes secret values).
- `GET /docs` — Interactive Swagger UI when `ENV` explicitly selects development mode.
- `POST /api/v1/extract-site` — SSRF-safe extractor for public HTML (DNS-pinned IP fetch, charset detection, `<main>`-first excerpt, headings, nav links, hex color hints).
- `POST /api/v1/generate-demo` — Live AI Website Design Preview generator (env-configurable Gemini `GEMINI_DEMO_MODELS`, default `gemini-3.5-flash-lite,gemini-3.1-flash-lite` → OpenRouter `OPENROUTER_DEMO_MODEL`, default `openrouter/free`) with HTML sanitization, safe in-preview anchor/form interceptor, provider cooldowns, and token usage aggregation.
- `POST /export-doc` — Executive document generator exporting `pdf`, `xlsx`, `docx`, `pptx`, or `csv` from validated `DocDocument` payloads (2 MB body cap, 20 s worker timeout, XML control-char stripping, formula-injection neutralization, Unicode/WinAnsi-safe PDF tables, full prose+table XLSX/CSV exports, and paginated PPTX slides).
- `POST /parse-file` — Safe in-memory parser for `.xlsx`, `.docx`, and `.pdf` uploads (magic-byte checks, ZIP-bomb entry/size/ratio pre-inspection, multi-sheet `.xlsx` extraction up to 5 sheets / 50 columns / 1,000 rows, 3.5 MB file cap, 20 s worker timeout).
- `GET /tts/voices` — Returns supported neural voice identifiers and labels.
- `POST /tts` — In-memory MP3 text-to-speech synthesis (`edge-tts`, 32 KB request cap, XML control-char stripping, 20 s timeout, 8 MB audio cap).

## Local Setup
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```
`app/core/config.py` loads `backend/.env` and then fills unset settings from the repository's `.env.local` for local development. Run tests in an isolated copy without either file.

## Environment Variables
- `FASTAPI_SHARED_SECRET` — Required `X-Internal-Secret` token outside explicit dev mode.
- `ALLOWED_ORIGINS` — Optional comma-separated CORS allowlist (defaults to `https://astrasai.in,https://www.astrasai.in` in non-dev environments; adds `localhost:3000` / `127.0.0.1:3000` only in dev).
- `GEMINI_API_KEY`, `OPENROUTER_API_KEY` — Upstream LLM provider keys (server-side only).
- `GEMINI_DEMO_MODELS`, `OPENROUTER_DEMO_MODEL` — Optional overrides for demo preview models.
- `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `REDIS_KEY_PREFIX` — Optional shared Redis cache and atomic Lua cooldown limiter.

## Connecting Next.js to FastAPI
In your Next.js `.env.local` or Vercel environment variables, add:
```dotenv
FASTAPI_URL=https://your-fastapi-service-url
FASTAPI_SHARED_SECRET=same-secret-configured-on-fastapi
```
When `FASTAPI_URL` is unset, `src/app/api/generate-demo/route.ts` handles generation directly in Node.js with zero breakage.

All mutating and internal routes require `X-Internal-Secret` outside explicit development mode. FastAPI returns provider token counts to the authenticated Next.js proxy when available. See [the operations runbook](../docs/OPERATIONS.md) for verification and rollback.
