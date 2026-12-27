# Astras AI — Enterprise Blueprint

**Vision:** Astras AI Enterprise OS — a strictly zero-additional-cost (`₹0`), modular, secure, production-oriented Agentic AI platform built on top of the existing Astras AI website, studios, and FastAPI backend.

## Delivered Workspace Modules

- **Overview (`/workspace`)** — Unified Enterprise OS navigation shell (Aurora Porcelain) with honest `Live` / `Beta` / `Plan` status badges.
- **Universal AI Playground (`/workspace/playground`)** — Free-only model comparison, sampling controls, JSON mode, confidential routing gate, shadow cost USD + `₹0` actual cost, and export.
- **Knowledge Hub (`/tools/rag-sandbox`)** — Hybrid BM25 + `gemini-embedding-001` RRF retrieval, parent-child chunks, PII/injection guard, ACL tags, dedup/versioning helper, MRR/nDCG evals.
- **Document Intelligence (`/tools/doc-studio`)** — Multi-format parser and PDF/XLSX/DOCX/PPTX export via FastAPI.
- **AI Agent Studio & MCP Hub (`/workspace/agents`)** — 10 least-privilege templates, bounded orchestrator-worker loop, context compaction, HITL approval gate, checkpoints, and stateless `/api/mcp` (`2026-07-28`).
- **Visual Workflow Studio (`/workspace/workflows`)** — React Flow (`@xyflow/react`) DAG builder with 16 node types, Kahn validator, retries/backoff, idempotency, error recovery, and HITL checkpoints.
- **Evaluation Studio (`/workspace/evals`)** — Deterministic zero-token golden retrieval runner.
- **Security Lab (`/workspace/security`)** — OWASP LLM Top 10 matrix, live red-team suite, injection/PII sandbox.
- **Observability & FinOps (`/workspace/observability`)** — Real provider budget utilization, Redis/QStash status, and `₹0` spend lock.
- **Model Engineering Lab (`/workspace/model-lab`)** — Approximate tokenizer, FP16/INT8/INT4 VRAM & KV cache estimator, GPU-vs-API break-even calculator, and clearly labeled batching simulation.

## Readiness Verdict

- **Branch `staging`:** Engineering phases 0–6 implemented and unit/CI verified.
- **Branch `main`:** Untouched pending explicit approval, live staging acceptance, and Dependabot review.
- **Commercial Pilot Recommendation:** **Conditional GO for controlled internal/staging pilot** after live Firebase/Upstash/Cloud Run/Gmail acceptance passes; **NO-GO for unrestricted public SLA production** on free-tier inference caps alone.
