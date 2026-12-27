# Astras AI — System Architecture

```mermaid
flowchart TB
  subgraph Client["Browser / Widgets / Channels"]
    UI["Next.js 16 + Aurora Porcelain UI\n(/workspace/*, /tools/*, /agent)"]
    WID["Embeddable Widget\n(/widget/[widgetId])"]
    WA["WhatsApp Cloud API"]
  end

  subgraph Web["Vercel — Next.js 16 Modular Monolith"]
    SEC["Guards: Origin, Rate Limit, Size Cap,\nPII/Injection Scan, Free-Only Lock"]
    TEN["Workspace Tenancy & RBAC\n(/api/workspaces/** + SHA-256 Audit Chain)"]
    GW["Universal LLM Gateway\n(/api/gateway/* — Groq/Gemini/OR/CF Text)"]
    TOOLS["Shared Zod Tool Registry\n(src/lib/agent/tools/)"]
    MCP["Stateless MCP 2026-07-28\n(/api/mcp + Allowlisted Client)"]
    ORCH["Bounded Orchestrator-Worker\n(/api/orchestrator/run)"]
    WF["React Flow DAG Engine\n(/api/workflows/run)"]
    GOV["Eval, Red-Team & FinOps\n(/api/evals/run, /api/observability/snapshot)"]
  end

  subgraph Workers["Isolated Compute & Queues"]
    QS["Upstash QStash\n(/api/jobs/whatsapp-process)"]
    PY["Cloud Run FastAPI\n(SSRF-pinned scraper, docs, parser, TTS)"]
  end

  subgraph State["₹0 Managed Data"]
    FA["Firebase Auth"]
    FS["Firestore (deny-by-default\n+ composite & 768d vector indexes)"]
    RD["Upstash Redis\n(Rate limits, cooldowns, cache)"]
  end

  UI & WID & WA --> SEC
  SEC --> TEN & GW & MCP & ORCH & WF & GOV
  MCP & ORCH & WF --> TOOLS
  ORCH & WF --> GW
  SEC <--> FA & FS & RD
  SEC --> QS --> PY
```

## Core Design Principles

- **Modular monolith + isolated worker** (no unnecessary microservices or Kubernetes in production).
- **Deterministic-first execution:** Run 0-token tools, validators, compaction, and verifiers before calling any LLM.
- **Single Tool Registry:** Shared across Agent Studio, MCP Server, and Workflow Studio.
- **Strict ₹0 enforcement:** `ALLOW_PAID_INFERENCE=false` default; free-tier exhaustion never falls back to paid APIs.
