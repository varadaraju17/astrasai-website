# V2.1 Foundation Stabilization checkpoint

Work is on `staging` from `52ae340`. The original handoff files were already untracked. Changes are local. Use GPT-6.2 Sol Medium for routine work and reserve Astra for architecture and security decisions. Default to the coordinator and one active subagent.

## Verified baseline

- A credential-free snapshot of `52ae340` passed TypeScript, ESLint, the Next.js production build, Vitest 22/22, Ruff, pytest 14/14, and Playwright Chromium 5/5. Build and browser checks were restricted to loopback.
- Chromium loopback baseline, median of three cold contexts, was 312,548 encoded JS bytes and 50 ms DOMContentLoaded on `/`, 308,832 bytes and 26 ms on `/login`, and 312,392 bytes and 32 ms on `/demo-preview`. These are local measurements with external browser traffic blocked.
- Prettier reported 88 pre-existing files with formatting differences. The repository formatting pass resolved these differences. The public npm audit found development advisories in the Vitest dependency tree.

## Implementation state

- Authorization, Firestore suspension rules, transactional preview admission, retryable account cleanup, and sandboxed HTML export are implemented locally. The root owns these changes and their regression tests.
- Backend work includes provider deadlines, reference and usage parity, streaming completion, atomic Redis quota admission, and an optional five-minute demo duplicate key. Authenticated usage writes use the `recordUserUsage` transaction. Demo duplicates return 409 without replaying the prior result, and FastAPI retains its independent IP cooldown.
- Frontend work includes document policy transitions, session and dashboard error handling, keyboard focus, preview downloads, deferred chat loading, and structured data cleanup.
- QA work includes staging PR checks, formatting enforcement, main-only production workflow guards, browser tests, the Firestore Emulator suite, and the operations runbook.

## Integrated verification

- Passed TypeScript, ESLint, Prettier, Next.js production build, Ruff, Vitest 42/42, pytest 19/19, Chromium 12/12 across the smoke and targeted runs, and Firestore Emulator 3/3. Emulator tests verified owner isolation, suspension, and actual Firestore concurrency at a preview cap. Provider and Redis failure cases used mocks.
- The two shared prompt files are byte-identical. Production npm audit reported zero advisories. Public PyPI metadata reported zero active advisories for the 32 installed backend distributions checked. Vitest was patched within 3.2.x. Two critical and one moderate development advisories remain in the Vitest dependency tree, and npm recommends a major upgrade. Review that upgrade separately before treating dependency security as cleared.
- Chromium loopback after changes, measured the same way as the baseline: `/` 312,844 bytes and 48 ms, `/login` 309,402 bytes and 23 ms, and `/demo-preview` 313,426 bytes and 12 ms. Treat these as local observations. Field Core Web Vitals remain unmeasured.
- Manual staging acceptance still needs authorized Firebase Google and email sign-in, verified Admin access, real Redis and provider behavior, FastAPI delegation, SMTP delivery, and deployment configuration. No commits, pushes, deployments, or production changes were made.
