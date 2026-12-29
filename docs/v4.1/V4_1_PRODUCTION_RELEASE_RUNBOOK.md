# Astras AI V4.1 production release and rollback

Candidate `15e62d86695e009aa19361a4d642e8c0932d7a00` on `staging`. Production baseline `fd839f1`. The annotated tag `v3.0-beta-2debe41` points to `2debe41` and records a staging baseline. Use the actual production deployment and serving revision as rollback targets.

## Before approval

1. Record exact-SHA GitHub Actions results for Next.js Web, FastAPI Backend, and Integration (Redis & Firestore Emulator). Run signed-in staging acceptance with synthetic data and distinct admin, editor, viewer, and non-member accounts. Cover Google and email sign-in, workspace permissions and approvals, RAG, a bounded free-tier inference check, Gmail delivery to an approved inbox, and offline PWA navigation.
2. Record the current Vercel production deployment ID, Cloud Run revision and traffic split, Firestore rules source, and ready index inventory. Confirm production and staging Firebase targets, Redis namespaces, backend routing, and the effective free-only configuration. Use existing resources and keep paid inference disabled.
3. The staging fixes for CodeQL alert #1 and the reported 103 Dependabot alerts on main are contact HTML escaping and the Next.js upgrade to `^16.5.3`. Confirm alert disposition after GitHub scans the resulting main commit.

## Release sequence after explicit approval

1. Confirm required composites in `astras-ai-main` are READY, including account activity and enterprise RAG queries. Compare with `firestore.indexes.json`. If an index is missing, get approval for the production index change and confirm it fits the existing zero-spend budget. Wait for READY before exposing any dependent routes. Review rules for compatibility with both frontend versions. The Firestore workflow deploys rules and indexes together on qualifying main pushes.
2. Check old frontend with candidate FastAPI and candidate frontend with old FastAPI. Cover shared-secret authentication, request and response schemas, Redis cooldowns, and document and demo paths. The current backend workflow runs a normal Cloud Run deploy on qualifying main pushes and does not specify `--no-traffic`. The Vercel, Firestore, and Cloud Run deployments can overlap. If compatibility requires ordered promotion, hold the merge until a separately approved workflow or release arrangement can enforce it. An approved zero-traffic revision on the existing service can be smoke-tested using a revision tag before an explicit traffic switch, subject to the ₹0 constraint. Record the serving revision before any switch.
3. Merge through protected main after sign-off. Monitor Vercel, Firestore and Cloud Run outcomes and confirm production artifacts and traffic. Smoke-test auth, newest-first activity, workspace access, demo, contact and offline behavior. Halt rollout on permission failures, missing indexes, payload incompatibility, repeated server errors or unexpected spend.

## Rollback

1. Halt further promotions. Restore the recorded Vercel deployment and Cloud Run traffic split in the order supported by the verified compatibility matrix. Confirm the active deployment and revision after rollback.
2. If rules caused the regression, redeploy the recorded production rules from an approved rollback commit. Preserve additive indexes during rollback to support either version. Index deletion requires a separate review. Code and traffic rollback do not restore Firestore data.
3. Use a protected revert PR to reconcile main and review its automatic deployment effects before merging. Recheck sign-in, workspace authorization, activity, backend health and logs. Record the incident and reopen the release gate.
