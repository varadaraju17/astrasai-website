# Astras AI — Deployment Runbook

> **Production branch policy:** Never push, merge, or deploy to `main` without explicit authorization. Validate all changes on `staging` first.

## Pre-Release Gate Checklist (`staging` → `main`)

Run and verify every check below against the exact `staging` candidate SHA:

1. **TypeScript, Lint & Formatting:**
   - `npx tsc --noEmit` (0 errors)
   - `npm run lint` (ESLint 9 flat config, 0 errors)
   - `npm run format:check` (Prettier formatting clean)
2. **160-Concept SSOT Integrity:**
   - `node scripts/check-concepts.mjs` (verifies `docs/concepts-160.json` IDs `1..160` and `summary.counts` match)
3. **Automated Test Suites & Production Build:**
   - `npm test` (Vitest 30 test files pass; note opt-in emulator/Redis suites skip cleanly when local services are absent)
   - `npm run build` (Next.js 16 production build succeeds with 0 route/SSR errors)
   - `npm run test:e2e` (Playwright Chromium smoke suite passes)
   - Backend checks: `cd backend && ruff check . && pytest tests` (38 tests across 8 files pass)
4. **Supply Chain & Dependabot Review:**
   - `npm audit --omit=dev --audit-level=critical` (`0` vulnerabilities on `staging`)
   - Review GitHub Security / Dependabot alerts on `main` (103 alerts were reported on `main` prior to merging updated `staging` lockfiles) before finalizing any production merge.
5. **Environment Variables Check (names only — never print or log secret values):**
   - Cost & kill switches: `ALLOW_PAID_INFERENCE=false`, optional `AI_GLOBAL_KILL_SWITCH`, `AI_DISABLED_PROVIDERS`, `PROVIDER_SOFT_LIMIT_PCT=80`, `PROVIDER_HARD_LIMIT_PCT=92`
   - Distributed state: `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, optional `REDIS_KEY_PREFIX`
   - Free-tier providers: `GROQ_API_KEY`, `GEMINI_API_KEY`, `OPENROUTER_API_KEY`, optional `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`
   - Backend bridge: `FASTAPI_URL`, `FASTAPI_SHARED_SECRET`
   - Firebase Admin: `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`, `ADMIN_EMAILS`
6. **Record Rollback Targets Before Merging:**
   - Current production Vercel deployment ID
   - Current Cloud Run revision name and traffic split (`astrasai-backend`)
   - Current `main` commit SHA for `firestore.rules` and `firestore.indexes.json`

## Authorized Rollout Sequence

Once explicitly authorized, merge the approved `staging` PR into `main`. Automated workflows trigger on `main`:

1. **Firestore Rules & Indexes (`.github/workflows/deploy-firestore.yml`):**
   - Triggered by changes to `firestore.rules`, `firestore.indexes.json`, or `firebase.json` (or `workflow_dispatch`).
   - Runs `npx -y firebase-tools@16.0.1 deploy --only firestore:rules,firestore:indexes --non-interactive`.
2. **FastAPI Backend (`.github/workflows/deploy-backend.yml`):**
   - Triggered by changes under `backend/**` (or `workflow_dispatch`).
   - Deploys `backend` to Cloud Run `astrasai-backend` (`--allow-unauthenticated`, `--memory 512Mi`, `--timeout 60`, `--min-instances 0`, `--max-instances 5`, `--concurrency 64`).
3. **Next.js Frontend & APIs (Vercel):**
   - Auto-deploys from `main` using Node 22.

## Live Post-Deploy Verification

Execute immediately after rollout completes (against production URLs, without exposing secrets):

1. `GET /api/health` → HTTP `200`, `status: 'ok'`, `backend: 'ok'`, `aiMaintenance: false`.
2. `GET /api/gateway/models` → `freeOnlyMode: true`; approved free-tier models listed.
3. `GET /api/mcp` → HTTP `200` server metadata / capabilities.
4. `GET /api/observability/snapshot` (as Admin) → HTTP `200`, `storageMode: 'redis'`, `actualCostUsd: 0`, `costStatus: 'confirmed_free'` (and verify non-admin gets `403`, guest gets `401`).
5. Smoke-check Firebase Auth sign-in/sign-out, `/workspace/playground`, `/workspace/agents`, `/demo-preview` CSP, and kill-switch configuration readiness.

## Rollback Procedure

- **Vercel:** Promote the recorded prior production deployment in the Vercel Dashboard.
- **Cloud Run:** Shift 100% traffic back to the recorded prior revision:
  `gcloud run services update-traffic astrasai-backend --to-revisions=<PRIOR_REVISION>=100 --region=<CLOUD_RUN_REGION> --project=<GCP_PROJECT_ID>`
- **Firestore:** Check out the recorded prior SHA of `firestore.rules` and redeploy via the protected `deploy-firestore.yml` workflow (preserve composite indexes in `firestore.indexes.json` unless intentionally reverting).
- **Post-Rollback:** Re-run the Live Post-Deploy Verification checks and ensure Next.js and FastAPI versions remain protocol-compatible as a pair.
