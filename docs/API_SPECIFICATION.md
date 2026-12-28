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

| Method & Path                                  | Auth / RBAC                                 | Purpose                                                                                |
| ---------------------------------------------- | ------------------------------------------- | -------------------------------------------------------------------------------------- |
| `GET /api/workspaces`                          | Active user                                 | Lists caller's workspace memberships.                                                  |
| `POST /api/workspaces`                         | Active user + Origin + RL                   | Creates Org + Workspace + Owner member + genesis audit entry.                          |
| `GET /api/workspaces/[workspaceId]`            | Member (or platform Admin)                  | Returns tenant-scoped workspace details and role.                                      |
| `PATCH /api/workspaces/[workspaceId]`          | `workspace:update`                          | Updates name, description, `confidentialOnly` flag.                                    |
| `GET /api/workspaces/[workspaceId]/members`    | `members:read`                              | Lists members.                                                                         |
| `POST /api/workspaces/[workspaceId]/members`   | `members:manage` + escalation guard + quota | Adds/updates member role (`admin`/`editor`/`viewer`; cannot overwrite `owner`).        |
| `DELETE /api/workspaces/[workspaceId]/members` | `members:manage`                            | Removes non-owner member (writes audit record).                                        |
| `GET /api/workspaces/[workspaceId]/audit`      | `audit:read`                                | Returns entries + live SHA-256 chain integrity report.                                 |
| `GET /api/workspaces/[workspaceId]/metrics`    | `members:read`                              | Returns tenant-scoped member count, `maxMembers`, `confidentialOnly`, and `updatedAt`. |

## Phase 2 — Universal LLM Gateway APIs

| Method & Path             | Auth / Guard                                                             | Purpose                                                                                                                                                     |
| ------------------------- | ------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/gateway/models` | Public (no secrets)                                                      | Returns `freeOnlyMode`, capability flags, privacy flags, nominal RPD, and `configured` booleans.                                                            |
| `POST /api/gateway/chat`  | Active user + Origin + `playground` flag (or Admin) + RL + PII redaction | Runs free-only completion with `temperature`, `topP`, `maxTokens`, `jsonMode`, `isConfidential`, latency, tokens, shadow USD value, and `actualCostUsd: 0`. |

## Phase 3 — MCP & Multi-Agent Orchestrator APIs

| Method & Path                | Auth / Guard                                               | Purpose                                                                                                                                                                                    |
| ---------------------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `GET /api/mcp`               | Public                                                     | Returns stateless MCP `2026-07-28` server metadata & public zero-cost tool catalog.                                                                                                        |
| `POST /api/mcp`              | IP RL (30/min) + 256 KB cap + optional session             | JSON-RPC 2.0 dispatcher (`initialize`, `server/discover`, `ping`, `tools/list`, `tools/call`, `resources/*`, `prompts/*`). Unauthenticated callers may only run zero-cost read-only tools. |
| `POST /api/orchestrator/run` | Active user + Origin + `agent_studio` flag (or Admin) + RL | Runs bounded orchestrator-worker pipeline (0-token workers → compaction → HITL gate → free-only synthesis → 0-token verifier + checkpoint).                                                |

## Phase 4 — Visual Workflow Studio APIs

| Method & Path                          | Auth / Guard                                                                                                           | Purpose                                                                                                                                                                          |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /api/workflows/run`              | Active user + Origin + `workflow_studio` flag (or Admin) + RL                                                          | Validates DAG (Kahn's sort, cycle/loop checks) and executes 16 node types with idempotency, retries/backoff, HITL pause/resume, error recovery, and `actualCostUsd: 0`.          |
| `POST /api/approvals/[runId]/decision` | Active user + Origin + fail-closed RL + 128 KB cap + workspace `admin`/`owner` (or platform `admin` for personal runs) | Dedicated HITL approval endpoint (`approved` / `rejected`) that verifies reviewer rank, enforces `confidentialOnly`, and resumes persisted workflow or orchestrator checkpoints. |

## Phase 5 — Evaluation & Observability APIs

| Method & Path                     | Auth / Guard                                                          | Purpose                                                                                                                                                            |
| --------------------------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `POST /api/evals/run`             | Active user + Origin + 64 KB cap                                      | Runs deterministic RAG golden evaluation (MRR, nDCG, precision, recall) and/or OWASP red-team security suite (0 LLM tokens).                                       |
| `GET /api/observability/snapshot` | Admin only (`requireActiveUser(req, 'admin')` + `observability` flag) | Returns live `freeOnlyMode`, distributed Redis/QStash status, `actualCostUsd: 0`, gateway latency percentiles, and real per-provider daily call/token utilization. |
