# Astras AI — Zero-Cost Infrastructure & FinOps Policy

**Additional software/infrastructure budget:** **₹0** (`ALLOW_PAID_INFERENCE` defaults to `'false'`).

## Approved Free-Tier & Local Stack

| Component               | Provider / Tool                                                    | Verified Free-Tier Cap (Dec 2026)                         | Hidden Cost / Catch                                                             |
| ----------------------- | ------------------------------------------------------------------ | --------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Web, API, Stateless MCP | Vercel Hobby (Fluid compute)                                       | 300s max function duration                                | Commercial usage / bandwidth terms                                              |
| Python Worker           | Cloud Run (`min 0, max 5, 512Mi`)                                  | Always-free monthly CPU/request quota                     | Egress & CPU spikes past free tier                                              |
| Auth, DB, Vector Store  | Firebase Auth + Firestore                                          | Spark daily reads/writes/storage                          | Vector & fan-out delete read/write usage                                        |
| Rate Limit & Cache      | Upstash Redis                                                      | 500K commands/month, 256 MB                               | Avoid polling loops (command-metered)                                           |
| Async Jobs              | Upstash QStash                                                     | 1,000 msgs/day (retries count)                            | 3-day log/DLQ retention on free tier                                            |
| Text Inference Pool     | Groq (`gpt-oss-120b`, `gpt-oss-20b`, `qwen/qwen3.8-27b`)           | 10 RPM / 100 RPD / 8K TPM / 200K TPD **per model**        | No parallel tool calls on `gpt-oss`                                             |
| Text + Embeddings       | Google Gemini AI Studio                                            | Flash / Flash-Lite / `gemini-embedding-001` (per-project) | Free-tier prompts may improve Google products (no unredacted confidential data) |
| Fallback Router         | OpenRouter `:free`                                                 | 20 RPM / 50 RPD (1,000 RPD after optional \$10 credit)    | Model list rotates; data policy varies per upstream                             |
| Text + Images           | Cloudflare Workers AI                                              | 10,000 Neurons/day hard stop                              | Does not train on content; larger models paid-only                              |
| Optional Dev/Local      | Ollama, `llama.cpp`, Valkey, Postgres+pgvector, Prometheus/Grafana | ₹0 software                                               | Local RAM/CPU/electricity/disk                                                  |

## Retired / Non-Free APIs (Do Not Rely On)

- **GitHub Models:** Retired July 30, 2026.
- **Mistral Free API ("Experiment"):** No free API usage (returns `402`).
- **Hugging Face Inference Providers:** No monthly credits on Free accounts.
- **OpenAI / Anthropic / Grok / DeepSeek:** No ongoing free API tier.

## Hard Enforcement Rules

1. **Free-only lock:** `ALLOW_PAID_INFERENCE` defaults to `'false'`; `reserveModelCall()` hard-blocks unapproved/paid models (`reason: 'paid_blocked'`).
2. **Confidential data gate:** Models flagged `trainsOnData: true` (e.g., Gemini free tier) are blocked when `isConfidential: true` (`reason: 'confidential_blocked'`).
3. **Never multi-account rotate** on the same provider to evade quotas (violates ToS). Scale strictly across distinct providers and separate per-model buckets.
4. **Deterministic first:** Execute 0-token tools (`audit_seo_html`, `extract_claim_evidence`, `audit_invoice_csv`, `search_supplied_text`, local BM25/cache) before any LLM call.
5. **Graceful degradation:** When free capacity is exhausted, return `503`/maintenance with `Retry-After` — never fall back to a paid model.
