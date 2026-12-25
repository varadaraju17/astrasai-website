# Astras AI operations

## Isolated verification

Use Node 22 and Python 3.12. Copy tracked source and the intended diff into a temporary directory. Keep dotenv files, credentials, and inherited service variables out of the test process. Use a fresh loopback port and restrict external requests when running the production build and Chromium smoke tests. Tests use mock providers and synthetic data. GitHub CI runs on pushes and PRs for `staging` and `main`.

For Firestore rules tests, use a local Firestore emulator with Java 25 and Firebase CLI 16.0.1. Run from a credential-free checkout with the demo project ID and the default IPv4 loopback emulator port.

```sh
PATH="/opt/homebrew/opt/node@22/bin:$PATH" npx firebase-tools@16.0.1 emulators:exec --only firestore --project demo-astras-v21 'npm test -- tests/firestore-rules.emulator.test.ts'
```

The suite skips when `FIRESTORE_EMULATOR_HOST` is unset or points outside `127.0.0.1`. It checks owner reads, suspended and anonymous denial, client write denial, and server-only collections. Keep dependency audits on public registries and provider keys out of the audit environment.

## Authentication, quotas, and data

- Admin sessions require a verified Firebase email. Role resolution accepts an existing Admin role or the configured verified-email allowlist. Suspension blocks protected operations, and the app attempts Firebase refresh-token revocation. A suspended owner can still request account deletion with valid credentials.
- Preview admission counts existing owned documents and serializes competing writes by updating the profile in the same Firestore transaction. Account deletion blocks new saves and usage writes, removes owned previews, user-linked usage and profile data, and removes the Firebase Auth user last. A server-only record keyed by a hash of the UID prevents a stale request from recreating the profile after deletion. Retry an interrupted deletion through the existing account action.
- Ask AI and demo generation reserve cooldown, personal daily quota, and global capacity together in Redis. Guest cache hits skip the global provider-capacity count. A configured Redis reservation failure returns 503 before contacting providers. Environments without Redis use per-instance limits. Accepted attempts retain their quota reservation when upstream consumption is unknown. FastAPI's separate IP cooldown remains in effect.
- Demo generation accepts an optional `Idempotency-Key` of 1–128 ASCII letters, digits, periods, underscores, or hyphens. Reuse by the same user within five minutes returns 409. The reservation stores no HTML and does not replay a response. Ambiguous FastAPI failures return 504 to avoid submitting the same generation to a second provider chain.
- FastAPI serves `/health`, `/api/v1/extract-site`, and `/api/v1/generate-demo`. Both POST routes require the shared secret outside development mode. Usage details stay in server-side logs. Preview HTML export opens inside a sandboxed iframe with a restrictive content policy.

## Release and rollback

Before an authorized release, record the source SHA, previous Vercel deployment, Cloud Run revision and traffic split, and the previous reviewed Firestore rules SHA. Check PR CI, Firebase authorized domains, staging credential isolation, and the environment variable names in the handoff. Production deployment jobs are restricted to `main`. Validate hosted branch and deployment controls before relying on them.

If release acceptance fails, use the recorded Vercel deployment and Cloud Run revision to restore traffic through their consoles. Restore the reviewed prior Firestore rules through the protected review and deployment workflow. Keep application and backend versions compatible during rollback. Firestore rules rollback changes authorization only. Handle any data recovery independently through authorized backups and review. Re-run session, Admin, preview, contact, and backend health checks after restoring service.
