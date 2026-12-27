# Astras AI V2.2 hardening report

## Executive summary

V2.2 is implemented locally on `staging` from `09c4c2e`. Isolated application, browser, Firestore, and Redis checks passed. The existing system stack and free-tier provider order are preserved. The release decision remains **NO-GO for production** until the deployment prerequisites and live staging acceptance pass. The local PWA work was excluded from the V2.2 verification snapshot.

## Findings and resolutions

| V2.1 finding                                                                  | V2.2 implementation and verification                                                                                                                                                                                                                                                                                                                   |
| ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| FastAPI resolved a hostname separately from its actual connection             | The scraper now connects to a vetted IP, retains the original TLS hostname and Host header, disables proxy inheritance and connection reuse, and validates every redirect. Offline fixtures inspect the actual dial address, TLS identity, and redirect destinations.                                                                                  |
| Node 22 could reject the pinned address                                       | The lookup returns the address in both Node callback shapes. The reference cache uses a new namespace on both stacks. Address checks and callback contracts passed targeted tests.                                                                                                                                                                     |
| Admin demotion and allowlist removal could leave privilege in place           | Explicit, bootstrap, and revoked grants have distinct behavior. Authorization re-reads the profile for existing sessions. Sensitive mutations recheck the actor in a transaction, and demotion attempts Firebase token revocation. Legacy records without grant provenance require current, verified bootstrap eligibility or deliberate reenrollment. |
| Cached AI settings could undo a kill switch or restore an old cap             | The app reads Firestore at admission and before each Next-controlled provider dispatch. A pause applies to Admins. Read failures and invalid caps fail closed. Admin PATCH writes supplied fields only. One FastAPI provider attempt is admitted per delegation round. Already admitted work can finish within its deadline.                           |
| Demo retries could consume quota twice, including backend cooldown rejections | The browser supplies an idempotency key. Redis atomically checks capacity and creates a receipt for demo reservations. Confirmed non-execution uses an exactly-once refund. Unknown provider outcomes retain the reservation, and the browser retains its key for the same brief within a mounted page.                                                |
| Proxy fallback could be unsafe or exhaust its budget                          | Confirmed connection failures and explicitly finished results can continue to the next configured provider. Uncertain transport or timeout outcomes stop further provider calls. Next and Python share bounded route budgets and allocate time across remaining attempts.                                                                              |
| Token reporting missed Ask AI and invalid-output attempts                     | Ask AI reads reported counts on JSON or streamed responses. Local and delegated providers emit attempt outcome, timing, and available counts in server telemetry. Unknown counts stay absent. Firestore usage events record the final result and do not control quota enforcement.                                                                     |
| Activity limited results before sorting                                       | Firestore now orders by `createdAt` before limiting. The corresponding collection index is included for an authorized rollout.                                                                                                                                                                                                                         |

## Modified files and decisions

| Area                         | Files                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Reference protection         | `backend/app/services/{scraper,url_safety}.py`, `src/lib/demo/{referenceExtractor,urlSafety}.ts`, `backend/tests/test_reference_hardening.py`, `tests/reference-hardening.test.ts`                                                                                                                                                                                                                                                                           |
| Auth and settings            | `src/lib/auth/{adminRole,session}.ts`, `src/lib/system/settings.ts`, `src/app/api/admin/{users,settings,overview}/route.ts`, `src/lib/account/previews.ts`, `src/app/api/previews/route.ts`, `tests/{authorization,system-settings}.test.ts`                                                                                                                                                                                                                 |
| Quota, fallback, and metrics | `src/lib/security/rateLimit.ts`, `src/lib/ai/{responder,telemetry}.ts`, `src/lib/demo/{fastApiProxy,localGenerator,providers}.ts`, `src/app/api/{ask,generate-demo}/route.ts`, `src/components/features/demo/DemoPreviewBuilder.tsx`, `src/types/index.ts`, `backend/app/{routers/demo,services/llm_providers}.py`, `backend/tests/test_demo_reliability.py`, `tests/{ai-route-reliability,redis-command-reliability,redis-concurrency.integration}.test.ts` |
| Data, dependencies, and docs | `src/app/api/account/activity/route.ts`, `firebase.json`, `firestore.indexes.json`, `package.json`, `package-lock.json`, `docs/{PROJECT_BLUEPRINT,OPERATIONS,V2_2_CHECKPOINT,V2_2_REPORT}.md`                                                                                                                                                                                                                                                                |

The application retains the Firebase Admin `jwks-rsa` override, Firestore deny-by-default rules, Gmail SMTP, Sentry privacy settings, and both sandboxed preview frames. The shared demo prompt copies remain byte-identical. Vitest moved from 3.2.6 to 4.1.12 on Node 22. The lockfile update changed development packages and preserved the production dependency versions.

## Verification and performance

| Quality gate                       | Result                                                                                                                                                          |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| TypeScript, ESLint, Prettier, Ruff | Passed                                                                                                                                                          |
| Next.js production build           | Passed, 53 static pages generated                                                                                                                               |
| Vitest                             | 51 ordinary tests passed. Five integration cases ran separately.                                                                                                |
| Local Redis 7.2.11                 | 2 passed. Concurrent duplicate admission, once-only refunds, and a lost admission reply exercised the actual Redis scripts. The REST envelope was simulated.    |
| Firestore emulator                 | 3 passed, including ownership, suspended access, and concurrent preview capacity                                                                                |
| pytest                             | 27 passed. The existing Starlette TestClient deprecation warning remains.                                                                                       |
| Playwright Chromium                | 12 passed, including CSP transitions, keyboard focus at mobile width, and fixture-based saved preview export                                                    |
| Dependency audits                  | Full and production npm audits reported zero findings. Public PyPI metadata reported zero active advisories for the 32 installed backend distributions checked. |

The tests used an isolated copy without project credentials. Browser and emulator traffic was restricted to loopback. Regression cases use synthetic records and providers.

| Route           | V2.1 → V2.2 initial encoded JS | V2.1 → V2.2 DOMContentLoaded |
| --------------- | -----------------------------: | ---------------------------: |
| `/`             |        311,925 → 311,925 bytes |                   48 → 49 ms |
| `/login`        |        308,483 → 308,483 bytes |                   24 → 24 ms |
| `/demo-preview` |        312,605 → 312,791 bytes |                   30 → 12 ms |

These are medians of three cold local Chromium contexts. The small bundle change and browser timing variation do not establish a field performance improvement.

## Remaining debt and unverified acceptance

- The idempotency window is finite. The UI preserves an uncertain submission key in memory during the current page session. The API does not replay results after a duplicate and cannot deduplicate callers that omit the key. A complete Redis outage may prevent receipt reconciliation. The server preserves quota safety and fails closed in that case.
- The pre-delegation settings check cannot cancel provider work already admitted. Existing trusted callers that omit the per-attempt header still use the legacy authenticated FastAPI chain. Keep that endpoint restricted to the authorized backend integration.
- Usage writes are best effort. Provider attempts without token metadata have unknown counts. Scope the Python advisory result to the installed environment and repeat it against the actual deployment resolution.
- **UNVERIFIED live:** Google and email sign-in, bootstrap recovery and demotion, suspension and deletion, deployed Firestore rules and index, real Upstash, kill switches on the deployed pair, real provider fallback and delegation, hosted reference TLS, demo lifecycle, Gmail delivery, the full device and accessibility matrix, field Core Web Vitals, cloud settings, and rollback rehearsal. The V2.2 changes were not deployed for this review.

## Deployment and rollback checklist

1. Obtain separate authorization for any commit, push, cloud change, merge, or deployment. Confirm an eligible verified staging Admin and independent staging credentials.
2. In the intended Firebase project, confirm the `usage_events` index on ascending `userId` and descending `createdAt` exists and is ready. Preserve unrelated indexes and record the current rules revision.
3. Record the previous Vercel deployment, Cloud Run revision and traffic split, and rules SHA. Verify credential names, Firebase domains, and shared-secret configuration through authorized consoles.
4. Validate a compatible FastAPI and Next.js pair on staging, including an approved test recipient for Gmail. Run the live acceptance cases above before requesting production approval.
5. On a failed acceptance check, restore the recorded web and backend pair and, if applicable, the reviewed prior Firestore rules through the protected workflow. Verify sessions, Admin permissions, previews, mail, and backend health after rollback.

**Final recommendation: NO-GO for production until live staging acceptance passes and the rollout index and verified Admin recovery path are confirmed.**
