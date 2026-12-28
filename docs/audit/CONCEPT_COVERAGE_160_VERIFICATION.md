# Astras AI — 160-Concept Coverage Verification (`staging` @ `06c1927`)

Authoritative machine-readable SSOT: `docs/concepts-160.json` (programmatically validated by `node scripts/check-concepts.mjs` → `PASS: 160 concepts validated, IDs 1..160 unique, summary.counts match`).

## Programmatic Totals

| Status | Count | % of 160 | Meaning |
| --- | ---: | ---: | --- |
| `VERIFIED` | **35** | **21.88%** | Wired end-to-end + automated test/CI evidence, no P0/P1 defect blocking concept |
| `UNVERIFIED` | **61** | **38.13%** | Implemented in code; needs live staging verification or has P1/P2 residual gaps |
| `LAB` | **11** | **6.88%** | Local Docker/script lab only (not deployed to cloud) |
| `SIM` | **3** | **1.88%** | Client-side calculator / deterministic simulation |
| `PLANNED` | **47** | **29.38%** | Missing, stubbed, or orphaned helper with 0 production callers |
| `BLOCKED` | **3** | **1.88%** | Blocked by ₹0 hardware/GPU/paid-API constraint |
| **TOTAL** | **160** | **100.00%** | — |

## Domain Breakdown
- **Backend Engineering (20):** `VERIFIED 7`, `UNVERIFIED 10`, `LAB 1`, `PLANNED 2`
- **LLM Engineering (20):** `VERIFIED 3`, `UNVERIFIED 5`, `LAB 4`, `PLANNED 6`, `BLOCKED 2`
- **RAG Engineering (20):** `VERIFIED 8`, `UNVERIFIED 5`, `LAB 1`, `PLANNED 6`
- **AI Agents (20):** `VERIFIED 3`, `UNVERIFIED 7`, `PLANNED 9`, `BLOCKED 1`
- **AI Evaluations (20):** `VERIFIED 5`, `UNVERIFIED 4`, `PLANNED 11`
- **AI System Design (20):** `VERIFIED 3`, `UNVERIFIED 10`, `PLANNED 7`
- **AI Security (20):** `VERIFIED 8`, `UNVERIFIED 11`, `PLANNED 1`
- **AI Deployment (20):** `VERIFIED 1`, `UNVERIFIED 3`, `LAB 5`, `SIM 3`, `PLANNED 8`

## Key Deep-Audit Notes for Next SSOT Revision
The following `VERIFIED` / `UNVERIFIED` entries should be re-checked during the next code fix pass (not modified silently during this read-only audit):
- **`#75 Human in the Loop` / `#132` / `#133`:** `06c1927` fixed server-side `ACTION_INTENT_RE` & peer-admin routing, **but** deep audit found `SEC-01` (consume-before-validate) & `SEC-02` (`dryRunNoLlm` flip). Keep `UNVERIFIED` until patched.
- **`#81 Golden Datasets` / Eval metrics:** `evalRunner.ts:94-100` `IDCG` bug & empty `expectedTerms` inflation must be fixed before upgrading any eval concept to `VERIFIED`.
- **`#69 MCP Clients` / `#135 MCP Server Trust`:** `mcp/client.ts` remains orphaned (0 non-test callers) → stays `PLANNED` / `UNVERIFIED`.
- **`#48`–`#55` RAG:** Split tenancy (`rag_workspaces` vs `workspaces` vs IndexedDB), child-vs-parent citation bug, and `docVersioning.ts` orphan remain open.
- **Note on `docs/CONCEPT_COVERAGE_160.md`:** Legacy prose top table is stale (Sprint 1); treat `docs/concepts-160.json` + this report as canonical.
