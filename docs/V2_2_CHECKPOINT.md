# V2.2 hardening checkpoint

Base is `09c4c2e` on `staging`. Local PWA edits and the pre-existing untracked handoff files were identified before changes. Commit, push, merge, and deploy require separate authorization.

- Reference fetching uses vetted-address connections and the Node 22 lookup contract. Isolated tests exercise IPv6, per-hop resolution, TLS hostname configuration, and prohibited address classes.
- Durable Admin grant and revocation states are implemented. Settings reads are authoritative and fail closed. Settings writes are field-specific and check the actor again in a transaction.
- Demo admission uses stable browser idempotency keys, atomic reservations and single-use refund receipts. Provider fallback distinguishes confirmed and uncertain outcomes. FastAPI returns control between delegated attempts for a new settings check. Unknown token counts are omitted from usage records.
- Vitest upgraded to 4.1.12 with no production dependency version changes. Both npm audits returned zero findings. Integrated checks passed with 51 Vitest, 27 pytest, 12 Chromium, 3 Firestore emulator, and 2 local Redis tests. See [the V2.2 report](V2_2_REPORT.md) for evidence, activation prerequisites, and remaining live acceptance gates.
