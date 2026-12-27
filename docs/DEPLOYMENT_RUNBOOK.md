# Astras AI — Deployment Runbook

> **Production branch policy:** Never push, merge, or deploy to `main` without explicit authorization. Always validate on `staging` first.

## Pre-Release Checklist

1. Confirm `CI` is green on `staging` (`tsc`, `eslint`, `prettier`, `vitest`, `npm audit`, `next build`, `Playwright E2E`, `ruff`, `pytest`).
2. Review Dependabot advisories on `main` (GitHub reported 103 alerts on default branch prior to merging `staging`).
3. Verify environment variables (names only — never print secrets):
   - `ALLOW_PAID_INFERENCE=false`
   - `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`
   - `GROQ_API_KEY`, `GEMINI_API_KEY`, `OPENROUTER_API_KEY` (+ optional `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`)
   - `FASTAPI_URL`, `FASTAPI_SHARED_SECRET`
   - Firebase Admin vars (`FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`)
4. Record rollback targets: current Vercel deployment ID, Cloud Run revision/traffic split, and Firestore rules/indexes SHA.

## Authorized Rollout Sequence

1. Merge approved `staging` PR into `main`.
2. GitHub Actions automatically triggers:
   - `deploy-firestore.yml`: deploys **`firestore:rules,firestore:indexes`** (fixed in Sprint 1).
   - `deploy-backend.yml`: deploys `backend/` to Cloud Run (`min-instances 0`, `max-instances 5`, `512Mi`).
   - Vercel deploys Next.js frontend & APIs from `main`.
3. Verify `/api/health`, `/api/gateway/models` (`freeOnlyMode: true`), `/api/mcp` (`GET`), login/logout, and kill switches.

## Rollback Procedure

- Vercel: Instant promote previous deployment.
- Cloud Run: Shift 100% traffic back to recorded prior revision (`gcloud run services update-traffic`).
- Firestore: Redeploy recorded prior `firestore.rules` & verify composite indexes remain intact.
