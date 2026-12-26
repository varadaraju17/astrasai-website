# Astras AI — Database & Multi-Tenant Design

**Primary ₹0 cloud database:** Google Cloud Firestore (deny-by-default rules, all mutations via Firebase Admin SDK).
**Optional local lab profile (Phase 6):** PostgreSQL + `pgvector` in Docker Compose (not deployed as a paid managed DB).

```mermaid
erDiagram
  ORGS ||--o{ WORKSPACES : contains
  WORKSPACES ||--o{ WORKSPACE_MEMBERS : grants
  WORKSPACES ||--o{ WORKSPACE_AUDIT_LOGS : tracks
  WORKSPACES ||--o{ RAG_WORKSPACES : scopes
  RAG_WORKSPACES ||--o{ RAG_CHUNKS : embeds
  USERS ||--o{ WORKSPACE_MEMBERS : belongs

  ORGS {
    string id PK
    string name
    string ownerUid
    string plan "free|pro"
  }
  WORKSPACES {
    string id PK
    string orgId FK
    string ownerUid
    string slug
    object quota "maxDailyRuns,maxMembers,maxKnowledgeChunks,confidentialOnly"
    number auditSeq
    string auditLastHash
  }
  WORKSPACE_MEMBERS {
    string id PK "workspaceId__userId"
    string orgId FK
    string workspaceId FK
    string userId FK
    string role "owner|admin|editor|viewer"
  }
  WORKSPACE_AUDIT_LOGS {
    string id PK
    number seq
    string workspaceId FK
    string actorUid
    string action
    string prevHash
    string hash "SHA-256 chain"
  }
```

## Phase 1 Collections (Server-Only / Deny-by-Default)

- `orgs` — Organization ownership and plan (`free` default).
- `workspaces` — Tenant configuration, quotas, `confidentialOnly` policy, and hash-chain tail (`auditSeq`, `auditLastHash`).
- `workspace_members` — Deterministic ID `{workspaceId}__{userId}` enforcing unique membership per user/workspace; indexed on `(userId ASC, createdAt DESC)`.
- `workspace_audit_logs` — Append-only SHA-256 hash-chained records written inside Firestore transactions; indexed on `(workspaceId ASC, seq ASC)`.

## Deployment Requirement

`firestore.indexes.json` is now auto-deployed alongside `firestore.rules` via `.github/workflows/deploy-firestore.yml` (gated to `main`).
