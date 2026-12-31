# Astras AI — Release Candidate Plan (`staging` → `main`)

> **Status:** DRAFT — **Do NOT merge to `main` until all NO-GO gates below are explicitly signed off.**  
> **Rollback Baseline:** `v3.0-beta-2debe41` · **Current `origin/main`:** `fd839f1` · **Additional Spend:** ₹0 (`ALLOW_PAID_INFERENCE=false`)

## 1. Verified CI Status on `staging` @ `f8ee772`
- **CI (`52915357843`):** `PASS`
  - `Next.js Web` — **success**
  - `Integration (Redis & Firestore Emulator)` — **success**
  - `FastAPI Backend` — **success**
- **Terraform Validate (Read-Only) (`52915357957`):** `PASS`
- **Live Local Gates:**
  - `scripts/shield/check-egress.mjs` — **17 / 17 `[GUARDED]`**
  - `npm audit --omit=dev` — **`0` critical, `0` high, `7` moderate (build-time `@sentry/nextjs` → `glob`/`minimatch`), `0` low**
  - `pip-audit` (`backend/requirements.txt`) — **`1` unpatched transitive advisory (`pillow 13.0.0`, `CVE-2026-137940`, `ImageMath` unused)**
  - `shared/demo-prompt.json` === `backend/app/services/demo_prompt.json` — **byte-identical**
  - `iframe sandbox="allow-scripts"` — **no `allow-same-origin`**

## 2. Infrastructure Impact of Merging to `main`
Merging to `main` triggers **two production workflows automatically**:
1. `.github/workflows/deploy-firestore.yml` — deploys `firestore.rules` (incl. 8 new default-deny `privacy_*` collections) & `firestore.indexes.json`.
2. `.github/workflows/deploy-backend.yml` — runs **zero-traffic canary deploy** (`--no-traffic --tag canary`), checks canary `/health` (3×), and shifts `100%` traffic **only** on `HTTP 200`.

## 3. Mandatory Pre-Merge Checklist (NO-GO Until Complete)
- [ ] **Staging Firestore indexes & rules:** Confirm `rag_workspaces` composite index is `READY` on both `astras-ai-staging` and `astras-ai-main` (`gcloud firestore indexes composite list`).
- [ ] **Authenticated multi-role staging acceptance:** Verify Google + Email login, `owner`/`admin`/`editor`/`viewer`/`non-member` RBAC boundaries, HITL approval, RAG ACL, free-only fallback, Shield `/api/shield/{consent,rights,incidents}`, Gmail delivery, and PWA offline behavior on the exact candidate SHA.
- [ ] **Capped free-tier LLM benchmark:** Run bounded live smoke verifying native tool-calling fallback, Shield egress redaction, and streaming SSE holdback.
- [ ] **Legal & DPDP copy review:** Qualified counsel review of `privacy-policy`, Shield notice text, retention windows (`90d`/`120d`/`180d`), and Rule 7 72-hour notice templates. Keep honest wording (*"DPDP-aligned privacy engineering"*, never statutory certification or registered Consent Manager).
- [ ] **GitHub Security tab check:** Confirm the `103` Dependabot alerts banner reflects old `main` (`fd839f1`) and will drop to the audited `staging` baseline (`0` critical / `0` high) post-merge.
- [ ] **Optional Shield cron secrets:** Configure `SHIELD_CRON_SECRET` & `SHIELD_CRON_URL` in dry-run mode only before enabling `SHIELD_RETENTION_AUTO_DELETE=true`.

## 4. Exact Rollback Order (If Production Regression Occurs)
1. **Frontend (Vercel):** Instant rollback in Vercel dashboard to previous `fd839f1` deployment.
2. **Backend (Cloud Run):** Shift `100%` traffic back to previous healthy revision (`gcloud run services update-traffic astrasai-backend --to-revisions=<PREV_REV>=100`).
3. **Firestore Rules:** Restore `firestore.rules` from tag `v3.0-beta-2debe41` and redeploy rules only (`--only firestore:rules`). *(Keep additive composite indexes intact.)*
4. **Git:** Create a revert PR on `main` (never force-push `main`).
