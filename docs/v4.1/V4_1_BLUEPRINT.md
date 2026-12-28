# Astras AI V4.1 — Architecture & Completion Blueprint

**Repository:** `varadaraju17/astrasai-website` (`staging` branch only; `main` untouched)
**V4.0 Baseline Commit:** `6a2cc73`
**Rollback Checkpoint:** `v3.0-beta-2debe41`
**Spend Constraint:** Strictly ₹0 additional expenditure (`ALLOW_PAID_INFERENCE=false`)

---

## 1. Verified V4.0 Baseline (Sprint 0)

- **TypeScript / ESLint / Build:** `tsc --noEmit` (`0`), `eslint .` (`0`), `next build` (`114` routes), `npm audit --omit=dev` (`0` vulnerabilities).
- **Frontend Unit Tests:** `40 passed | 2 skipped (42 files)`, `213 passed | 7 skipped (220 tests)`.
- **FastAPI Backend:** `39 passed` (`pytest`), `ruff check backend/` (`0` errors).
- **160-Concept Registry:** `52` VERIFIED · `55` UNVERIFIED · `11` LAB · `3` SIM · `36` PLANNED · `3` BLOCKED (`160` total).
- **Browser UX (`/workspace/chat`):** Desktop (`1280×800`), Tablet (`768×1024`), Mobile (`390×844`) HTTP `200`, `1` `<main>`, `0` overflow, `0` console errors.
- **Environment-Gated Blockers (Reported Honestly as BLOCKED Locally):**
  1. `tests/firestore-rules.emulator.test.ts` (5 skipped — `firebase` CLI not installed locally).
  2. `tests/redis-concurrency.integration.test.ts` (2 skipped — `redis-server` / `valkey-server` not installed locally).
  3. Authenticated multi-role (`admin`/`editor`/`viewer`/`non-member`) live staging smoke & live external LLM benchmark (awaiting isolated non-prod test accounts).
  4. GitHub Actions CI & 1 open Code Scanning alert (requires GitHub UI/token).

---

## 2. V4.1 Strategic Program (Sprints 0–8)

1. **Sprint 0 — Baseline & Release Gate:** Lock `6a2cc73` baseline, preserve `v3.0-beta-2debe41` rollback, document blockers, and initialize tracker.
2. **Sprint 1 — Existing Implementation Verification (55 UNVERIFIED Concepts):** Inspect source + tests for all 55 `UNVERIFIED` concepts; add missing deterministic/API tests; promote only concepts meeting acceptance criteria (distinguishing local/unit-tested from cloud-blocked).
3. **Sprint 2 — Brain 2.0, Agent Studio 2.0, Multi-Agent & Memory 2.0:** Multi-intent decomposition, confidence-aware escalation, holdout intent dataset, draft/published agent states, duplication, search, memory correction/expiration/access logs.
4. **Sprint 3 — Enterprise RAG 2.0 & Document Intelligence:** Separate dev vs holdout multi-doc/numerical/contradiction/multilingual RAG evals, adaptive top-k, citation validation, unified Doc Intelligence error/confidence handling.
5. **Sprint 4 — Workflow Studio 2.0 & MCP Marketplace:** Bounded parallel node execution, conditional branches, exponential backoff, connector registration & execution history.
6. **Sprint 5 — Adaptive AI Gateway 2.0 & Token Optimization:** Task-specific routing profiles, prefix/exact/semantic cache invalidation on source/permission change, measured token & latency comparison.
7. **Sprint 6 — Unified Chat 2.0, Projects & UI/UX Polish:** Conversation search/rename/delete, attachments, scroll anchoring, clean Aurora Porcelain + dark-mode AA polish across studios.
8. **Sprint 7 — Planned & Lab/Sim Concepts:** Prioritize feasible zero-cost `PLANNED` concepts (e.g., Few-Shot Prompting, Error Analysis, Rubric Scoring, Answer Relevance, Tool-Call Accuracy, Trajectory Evals) and reproducible `LAB`/`SIM` experiments.
9. **Sprint 8 — Security, Reliability & Final V4.1 Gate:** Targeted security regression, bounded concurrency/failure recovery tests, `V4_1_FINAL_RELEASE_GATE.md`, and final `concepts-160.json` audit.
