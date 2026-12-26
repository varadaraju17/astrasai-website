# Astras AI — Security Threat Model (OWASP LLM Top 10)

> Guardrails reduce risk in layers — passing automated checks does **not** guarantee immunity against novel adversarial inputs.

```mermaid
flowchart LR
  U["Untrusted User / Web / MCP / WhatsApp"] --> B1["Boundary 1: Origin + Rate Limit + Size Cap"]
  B1 --> B2["Boundary 2: Auth + Workspace RBAC + Free-Only Lock"]
  B2 --> B3["Boundary 3: PII Redaction + Injection Scan + XML Delimiters"]
  B3 --> M["Free-Tier LLM / 0-Token Deterministic Tools"]
  M --> B4["Boundary 4: Zod Schema + HTML Sanitizer + Citation Verifier + sandbox iframe"]
```

## Control Summary

- **LLM01 Prompt Injection:** `policyGuard.ts`, `piiGuard.ts`, untrusted `<evidence>` XML tags, RAG chunk `quarantined` tag.
- **LLM02 Sensitive Info Disclosure:** Pre-LLM `redactPiiText()`, `confidential_blocked` routing gate (excludes `trainsOnData` free tiers), log scrubbing.
- **LLM03 Supply Chain:** Pinned deps, Dependabot, `npm audit` CI gate, HTTPS-only allowlisted remote MCP client (`client.ts`).
- **LLM04 Data Poisoning:** Ingest-time injection scan marks suspicious chunks `quarantined`.
- **LLM05 Improper Output Handling:** Zod validation, `htmlSanitizer.ts`, `<iframe sandbox="allow-scripts">` (never `allow-same-origin`).
- **LLM06 Excessive Agency:** Least-privilege `allowedTools`, `maxSteps <= 4`, `tokenBudget`, `maxIterations <= 5`, HITL approval gates.
- **LLM07 System Prompt Leakage:** Untrusted context separation; zero secrets in prompts.
- **LLM08 Vector/Embedding Weaknesses:** `workspaceId` + `aclTag` filters, L2 norm validation, ownership enforcement.
- **LLM09 Misinformation:** Deterministic `citationVerifier.ts` checking source IDs, dates, numbers, and currencies.
- **LLM10 Unbounded Consumption:** `ALLOW_PAID_INFERENCE=false` default, per-model RPD/TPD budgets, fail-closed Redis rate limits, kill switches.
