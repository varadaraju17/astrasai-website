# Astras AI operations

## Isolated verification

Use Node 22 and Python 3.12. Copy tracked source and the intended diff into a temporary directory. Keep dotenv files, credentials, and inherited service variables out of the test process. Use a fresh loopback port and restrict external requests when running the production build and Chromium smoke tests. Tests use mock providers and synthetic data. GitHub CI runs on pushes and PRs for `staging` and `main`.

For Firestore rules tests, use a local Firestore emulator with Java 25 and Firebase CLI 16.0.1. Run from a credential-free checkout with the demo project ID and the default IPv4 loopback emulator port.

```sh
PATH="/opt/homebrew/opt/node@22/bin:$PATH" npx firebase-tools@16.0.1 emulators:exec --only firestore --project demo-astras-v21 'npm test -- tests/firestore-rules.emulator.test.ts'
```

The suite skips when `FIRESTORE_EMULATOR_HOST` is unset or points outside `127.0.0.1`. It checks owner reads, suspended and anonymous denial, client write denial, and server-only collections. Keep dependency audits on public registries and provider keys out of the audit environment.

## Authentication, quotas, and data

- Admin sessions require a verified Firebase email. Explicit grants use `adminGrant: 'explicit'`. Demotion writes `adminGrant: 'revoked'`, which overrides bootstrap enrollment. Bootstrap and unclassified legacy Admin records require current membership in `ADMIN_EMAILS`. Verify a working, verified allowlisted Admin before rollout. If none remains, an authorized Firebase operator must verify the intended identity and restore its specific grant out of band.
- Preview admission counts existing owned documents in the same transaction as the save. Account deletion blocks new saves and usage writes, removes owned data, and removes Firebase Auth last. A server-only hashed UID marker prevents a stale request from recreating the profile. An owner with valid credentials can retry a partial deletion.
- Ask AI and demo generation read authoritative Firestore settings at admission and before Next.js dispatches each provider attempt. FastAPI returns control after each unsuccessful delegated attempt so Next.js can recheck settings before the next one. A pause applies to Admins. Firestore errors and invalid caps fail closed. A PATCH writes only supplied fields. Work already admitted for one provider attempt can finish within its deadline.
- Redis reserves cooldown, personal quota, and global quota together. Guest cache hits skip provider capacity. Vercel preview and production require Redis for AI admission. Confirmed demo non-execution can be refunded once. Unknown provider outcomes retain the reservation. FastAPI retains its separate IP cooldown.
- The demo UI reuses its `Idempotency-Key` for the same submission when the outcome is uncertain. The optional API header accepts 1–128 ASCII letters, digits, periods, underscores, or hyphens. A duplicate within 24 hours returns 409 per user. The reservation stores no HTML and does not replay a result.
- FastAPI serves `/health`, `/api/v1/extract-site`, and `/api/v1/generate-demo`. Both POST routes require the shared secret outside explicit development. Reference fetching connects to a vetted public address and retains the original TLS identity. The new cache namespace is `ref-v22`. Token counts are omitted when unavailable. Preview HTML export retains the sandboxed iframe.

## Release and rollback

Before an authorized release, record the source SHA, previous Vercel deployment, Cloud Run revision and traffic split, and the previous reviewed Firestore rules SHA. Check PR CI, Firebase authorized domains, staging credential isolation, and the environment variable names in the handoff. Production deployment jobs are restricted to `main`. Validate hosted branch and deployment controls before relying on them. For recovery, roll back the web and FastAPI versions as a compatible pair so delegated generation returns the expected execution statuses.

Before switching the web deployment to V2.2, confirm the Firestore composite index on `usage_events` is ready with `userId` ascending and `createdAt` descending. Compare existing indexes before applying the definition in `firestore.indexes.json` and preserve unrelated indexes. Coordinate the FastAPI rollout with Next.js so the web tier can read its authenticated execution-outcome headers.

If release acceptance fails, use the recorded Vercel deployment and Cloud Run revision to restore traffic through their consoles. Restore the reviewed prior Firestore rules through the protected review and deployment workflow. Keep application and backend versions compatible during rollback. Firestore rules rollback changes authorization only. Handle any data recovery independently through authorized backups and review. Re-run session, Admin, preview, contact, and backend health checks after restoring service.
