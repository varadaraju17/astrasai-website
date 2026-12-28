# Astras AI — Database, Redis & Multi-Tenant Isolation Audit (`staging` @ `06c1927`)

---

## 1. Critical Multi-Tenant Data Model Finding

- **[P0] Three Disconnected Knowledge/Workspace Models:**
  1. **Enterprise Workspaces (`src/lib/workspace/store.ts`):** `orgs`, `workspaces`, `workspace_members`, `workspace_audit_logs` (RBAC + SHA-256 chain).
  2. **Cloud RAG (`src/lib/agent/rag/firestoreVectorStore.ts`):** `rag_workspaces`, `rag_chunks`, `rag_widgets`, `rag_leads`, `rag_eval_cases` keyed solely by `userId` — **no `orgId`, no link to `workspaces`, no team RBAC, no audit trail**.
  3. **Local Browser RAG (`localStore.ts`):** IndexedDB `astras-rag-library-v1` keyed by raw workspace name strings (`['Default']`).

## 2. Firestore Rules, Indexes, Backups & Transaction Audit

- **Live Index Status:** **`6/6` composite indexes `READY`** on both `astras-ai-staging` and `astras-ai-main` (`usage_events`, `rag_leads`, `rag_chunks` ×2, `workspace_members`, `workspace_audit_logs`).
- **Live DB Protection:**
  - `astras-ai-main`: **`DELETE_PROTECTION_ENABLED`**, `freeTier: true`, **`POINT_IN_TIME_RECOVERY_DISABLED`**, **`0` backup schedules** (no restore drill executed).
  - `astras-ai-staging`: `billingEnabled: false`, `firestore.rules` deployed, `DELETE_PROTECTION_DISABLED`, `POINT_IN_TIME_RECOVERY_DISABLED`.
- **Emulator Coverage Gap (`F-12`):** CI `integration` job passes **`4/4`** on `users`, `saved_previews`, `orgs`, `workspaces`, `workspace_members`, `workspace_audit_logs`, partial `account_deletions`. **Missing emulator tests:** `rag_workspaces`, `rag_chunks`, `rag_widgets`, `rag_leads` (PII), `rag_eval_cases`, `usage_events`, `daily_quotas`, `tool_runs`, `system_settings`, `admin_logs`.
- **Transaction & Atomicity Gaps:**
  - **P1:** `upsertWorkspaceMember` & `removeWorkspaceMember` (`store.ts:224-332`) never re-read actor role inside the transaction (TOCTOU) and allow peer-admin demotion→delete.
  - **P1:** `deletion.ts:53-62` checks `otherActiveAdmins` outside the transaction (last-admin race) and leaves `workspace_members`, `orgs`, `workspaces`, `workspace_audit_logs`, `admin_logs`, Redis orphans.
  - **P2:** `createWorkspaceWithOrg` (`store.ts:116-127`) writes `workspace.created` audit entry outside `batch.commit()`; `admin/users` & `admin/settings` log outside transaction.
  - **P2:** `listWorkspaceAuditEntries(afterSeq > 0)` (`store.ts:365-386`) skips `computeAuditEntryHash(entry)` recomputation on paged slices.
  - **P2:** `syncChunksToFirestoreVectors` (`firestoreVectorStore.ts:207-281`) has a concurrent sync race deleting active chunks of a newer sync; `rag-sync` without `workspaceId` bypasses `3`/`15`/`50` cap; `rag-workspaces` & `rag-widgets` check caps outside transactions; `deleteRagWorkspace` orphans `rag_eval_cases`.

## 3. Redis Key Namespace & Isolation Audit

| Module | Key Prefix Strategy | Findings |
| --- | --- | --- |
| `persistentState.ts` | `REDIS_KEY_PREFIX` or `VERCEL_ENV === 'preview' ? 'staging:state:' : 'state:'` | Clean on Vercel; **non-Vercel staging without `REDIS_KEY_PREFIX` collides with prod**. |
| `providerBudget.ts`, `rateLimit.ts`, `redisCache.ts` | Same `VERCEL_ENV === 'preview'` check | Accepted pragmatic shared-DB trade-off for low-traffic ₹0 setup; strictly recommend separate DB at production scale. |
| `backend/app/core/config.py:72-76` | Same convention | `redisCache.ts:18` & `cache.py:34` miss token placeholder & protocol checks. |
| `whatsapp/client.ts` | `wa-msg:${msg.id}` | Unvalidated raw `msg.id` — hash it like `hashSender`. |
| `providerBudget.ts` `storageMode` | Module-level `lastRedisFailureMs`/`lastRedisSuccessMs` | Updated only in `recordProviderTokens` & `reserveMinuteTokensAtomic` — missed by `rateLimit.ts`, cooldowns, and `persistentState.ts`. |

## 4. Environment Separation Summary
- **Local `.env.local`:** Currently points to `astras-ai-main` + production Cloud Run URL (`FASTAPI_URL`).
- **Vercel Preview (`staging`):** Has `CLOUDFLARE_*`, `WHATSAPP_*`, Preview `FIREBASE_*` (operator must confirm `FIREBASE_PROJECT_ID=astras-ai-staging`).
- **Vercel Production (`main`):** Missing `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_AI_API_TOKEN` (must copy before `main` merge!).
