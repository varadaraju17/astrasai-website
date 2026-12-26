# Astras AI — Enterprise API Specification

```mermaid
flowchart LR
  C["Browser / Client"] -->|"Origin + Cookie"| W["Next.js 16 API Routes"]
  W --> G1["Auth & RBAC\nrequireActiveUser / hasWorkspacePermission"]
  G1 --> G2["Rate Limit & Free-Only Budget\nreserveModelCall"]
  G2 --> GW["Universal LLM Gateway\n/api/gateway/*"]
  G2 --> WS["Enterprise Workspaces\n/api/workspaces/**"]
  G2 --> RAG["Knowledge Hub\n/api/tools/rag-*"]
  G2 --> PY["FastAPI Worker\nX-Internal-Secret"]
```

## Phase 1 — Enterprise Workspace APIs

| Method & Path | Auth / RBAC | Purpose |
|---|---|---|
| `GET /api/workspaces` | Active user | Lists caller's workspace memberships. |
| `POST /api/workspaces` | Active user + Origin + RL | Creates Org + Workspace + Owner member + genesis audit entry. |
| `GET /api/workspaces/[workspaceId]` | Member (or platform Admin) | Returns tenant-scoped workspace details and role. |
| `PATCH /api/workspaces/[workspaceId]` | `workspace:update` | Updates name, description, `confidentialOnly` flag. |
| `GET /api/workspaces/[workspaceId]/members` | `members:read` | Lists members. |
| `POST /api/workspaces/[workspaceId]/members` | `members:manage` + escalation guard + quota | Adds/updates member role (`admin`/`editor`/`viewer`; cannot overwrite `owner`). |
| `DELETE /api/workspaces/[workspaceId]/members` | `members:manage` | Removes non-owner member (writes audit record). |
| `GET /api/workspaces/[workspaceId]/audit` | `audit:read` | Returns entries + live SHA-256 chain integrity report. |

## Phase 2 — Universal LLM Gateway APIs

| Method & Path | Auth / Guard | Purpose |
|---|---|---|
| `GET /api/gateway/models` | Public (no secrets) | Returns `freeOnlyMode`, capability flags, privacy flags, nominal RPD, and `configured` booleans. |
| `POST /api/gateway/chat` | Active user + Origin + `playground` flag (or Admin) + RL + PII redaction | Runs free-only completion with `temperature`, `topP`, `maxTokens`, `jsonMode`, `isConfidential`, latency, tokens, shadow USD value, and `actualCostUsd: 0`. |
