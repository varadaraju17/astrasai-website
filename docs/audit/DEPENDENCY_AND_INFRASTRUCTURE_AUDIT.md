# Astras AI — Dependency, Supply Chain & Infrastructure Audit (`staging` @ `06c1927`)

---

## 1. Dependency Vulnerability & Hygiene Status

| Ecosystem | Check Command | Result | Details |
| --- | --- | --- | --- |
| **npm (`staging`)** | `npm audit --audit-level=low` | **PASS — `0` vulnerabilities** | CI also runs blocking `npm audit --omit=dev --audit-level=critical`. |
| **npm (`main` @ `fd839f1`)** | GitHub Dependabot | **`103` open** (`5` crit, `44` high, `48` mod, `6` low) | Caused by stale `next: ^14.2.5` / `react: ^18.3.1` on `main`; cleared upon merging `staging` (`next: ^16.5.3` / `react: ^19.3.1`). |
| **Python (`backend/requirements.txt`)** | `pip-audit -r backend/requirements.txt --ignore-vuln CVE-2026-137940` | **PASS — exit `0` (`1` ignored)** | All 13 top-level deps exact-pinned; `pypdf==7.4.2` eliminated `104/105` advisories. Only upstream-unpatched transitive `pillow==13.0.0` (`CVE-2026-137940`, `ImageMath` unused) remains as a **documented blocking-gate exception** in `.github/workflows/ci.yml`. |
| **GitHub Code Scanning** | GitHub Security tab | **`1` open alert (UNVERIFIED)** | `gh` CLI unavailable in shell — operator must inspect/triage in UI. |

### Unused npm Dependencies (Safe to Remove)
- `@tailwindcss/forms` (`package.json:19`) — 0 imports, `tailwind.config.ts:50` has `plugins: []`.
- `clsx` (`package.json:23`) — 0 imports (only listed in `next.config.mjs:68`).
- `tailwindcss-animate` (`package.json:31`) — 0 imports, `tailwind.config.ts:50` has `plugins: []`.
- All 13 Python packages in `backend/requirements.txt` are used (`python-multipart` needed by FastAPI `UploadFile`).

---

## 2. CI/CD & Cloud Infrastructure Posture

- **GitHub Actions CI `#41` (`52160633319` on `06c1927`):** **3/3 GREEN (`6m 48s`)**
  - `Next.js Web` (`6m 33s`): `tsc`, `eslint`, `prettier`, `check-concepts.mjs` (`160/160`), `vitest` (`29/29`, `158` passed), `npm audit` (`0`), `next build` (`103/103`), Playwright E2E (`23/23`). *(2 transient checkout network retry annotations.)*
  - `FastAPI Backend` (`30s`): `ruff`, blocking `pip-audit --ignore-vuln CVE-2026-137940`, `pytest` (`38/38`).
  - `Integration (Redis & Firestore Emulator)` (`1m 47s`): `redis:7-alpine` (`2/2`) + JDK 25 `firebase-tools@16.0.1` (`4/4`).
- **Node 20 Deprecation Warnings:** Actions v4/v5 (`checkout@v4`, `setup-node@v4`, `setup-python@v5`) log harmless Node 20→24 transition notices.
- **Deploy Workflows:** `deploy-backend.yml` and `deploy-firestore.yml` trigger strictly on `main`. Uses static `GCP_SA_KEY` (confirmed active) rather than Workload Identity Federation (WIF).
- **Cloud Run (`astrasai-backend`, `astras-ai-main`, `asia-south1`):**
  - Live revision `astrasai-backend-00003-qsk` (`maxScale: 3`, `concurrency: 80`, missing `/generate-demo` until `main` merge); `2` older revisions ready for rollback.
  - IAM: **`allUsers` → `roles/run.invoker`** (`F-25`), guarded by constant-time `X-Internal-Secret` (`GET /tts/voices` verified `401`).
  - Uptime check `astrasai-backend-health-uptime-check-Tc7gVBY2lek` + alert policy **`astrasai-backend health down (>5m)`** **`ENABLED: True`**.
- **GCP Billing & Firestore:**
  - `astras-ai-main`: **`billingEnabled: true`**, Firestore **`DELETE_PROTECTION_ENABLED`**, `freeTier: true`, `6/6` indexes **`READY`**, `POINT_IN_TIME_RECOVERY_DISABLED`, `0` backup schedules.
  - `astras-ai-staging`: **`billingEnabled: false`**, `firestore.rules` deployed, `6/6` indexes **`READY`**, `run.googleapis.com` disabled.
- **Vercel Env Vars:** Preview has `CLOUDFLARE_*`, `WHATSAPP_*`, `FIREBASE_*`, `NEXT_PUBLIC_FIREBASE_*`; **Production is missing `CLOUDFLARE_ACCOUNT_ID` & `CLOUDFLARE_AI_API_TOKEN`** (must copy before `main` merge!).
- **Docker Compose Local Lab (`docker-compose.local.yml`):** Bound `127.0.0.1`, version tags (not SHA digests), `mem_limit` set, `infra/prometheus.local.yml` scrape commented out (no FastAPI `/metrics`).
