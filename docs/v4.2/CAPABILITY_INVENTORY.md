# Astras AI V4.2 capability inventory

Source baseline `15e62d8`. Entries establish source presence. Runtime verification belongs in the implementation checkpoint and release report.

## Next.js pages (43)

| Path | Source |
| --- | --- |
| `/about` | `src/app/about/page.tsx` |
| `/admin` | `src/app/admin/page.tsx` |
| `/agent` | `src/app/agent/page.tsx` |
| `/blog/[slug]` | `src/app/blog/[slug]/page.tsx` |
| `/blog` | `src/app/blog/page.tsx` |
| `/case-studies` | `src/app/case-studies/page.tsx` |
| `/contact` | `src/app/contact/page.tsx` |
| `/dashboard` | `src/app/dashboard/page.tsx` |
| `/demo-preview` | `src/app/demo-preview/page.tsx` |
| `/faq` | `src/app/faq/page.tsx` |
| `/features` | `src/app/features/page.tsx` |
| `/login` | `src/app/login/page.tsx` |
| `/offline` | `src/app/offline/page.tsx` |
| `/` | `src/app/page.tsx` |
| `/pricing` | `src/app/pricing/page.tsx` |
| `/privacy-policy` | `src/app/privacy-policy/page.tsx` |
| `/services/[slug]` | `src/app/services/[slug]/page.tsx` |
| `/services/ai-agents` | `src/app/services/ai-agents/page.tsx` |
| `/services/ai-website-development` | `src/app/services/ai-website-development/page.tsx` |
| `/services/detail` | `src/app/services/detail/page.tsx` |
| `/services` | `src/app/services/page.tsx` |
| `/terms-of-service` | `src/app/terms-of-service/page.tsx` |
| `/tools/claim-evidence` | `src/app/tools/claim-evidence/page.tsx` |
| `/tools/doc-studio` | `src/app/tools/doc-studio/page.tsx` |
| `/tools/image-studio` | `src/app/tools/image-studio/page.tsx` |
| `/tools/invoice-auditor` | `src/app/tools/invoice-auditor/page.tsx` |
| `/tools/marketing-studio` | `src/app/tools/marketing-studio/page.tsx` |
| `/tools` | `src/app/tools/page.tsx` |
| `/tools/rag-sandbox` | `src/app/tools/rag-sandbox/page.tsx` |
| `/tools/seo-snapshot` | `src/app/tools/seo-snapshot/page.tsx` |
| `/tools/url-inspector` | `src/app/tools/url-inspector/page.tsx` |
| `/tools/voice-studio` | `src/app/tools/voice-studio/page.tsx` |
| `/widget/[widgetId]` | `src/app/widget/[widgetId]/page.tsx` |
| `/workspace/agents` | `src/app/workspace/agents/page.tsx` |
| `/workspace/chat` | `src/app/workspace/chat/page.tsx` |
| `/workspace/evals` | `src/app/workspace/evals/page.tsx` |
| `/workspace/model-lab` | `src/app/workspace/model-lab/page.tsx` |
| `/workspace/observability` | `src/app/workspace/observability/page.tsx` |
| `/workspace` | `src/app/workspace/page.tsx` |
| `/workspace/playground` | `src/app/workspace/playground/page.tsx` |
| `/workspace/security` | `src/app/workspace/security/page.tsx` |
| `/workspace/team` | `src/app/workspace/team/page.tsx` |
| `/workspace/workflows` | `src/app/workspace/workflows/page.tsx` |

## Next.js API handlers (61)

| Path | Methods |
| --- | --- |
| `/api/account/activity` | GET |
| `/api/account/profile` | PATCH |
| `/api/account` | DELETE |
| `/api/admin/logs` | GET |
| `/api/admin/overview` | GET |
| `/api/admin/settings` | GET, PATCH |
| `/api/admin/users` | GET, PATCH |
| `/api/agent/run` | POST |
| `/api/agent/skills` | GET |
| `/api/agents` | GET, POST, PATCH |
| `/api/approvals/[runId]/decision` | POST |
| `/api/ask` | POST |
| `/api/auth/session` | GET, POST, DELETE |
| `/api/brain` | POST |
| `/api/contact` | POST |
| `/api/conversations/[conversationId]/messages` | GET, POST |
| `/api/conversations` | GET, POST, DELETE |
| `/api/demo/fetch-reference` | POST |
| `/api/evals/run` | POST |
| `/api/gateway/chat` | POST |
| `/api/gateway/models` | GET |
| `/api/gateway/stream` | POST |
| `/api/generate-demo` | POST |
| `/api/health` | GET |
| `/api/jobs/whatsapp-process` | POST |
| `/api/mcp/client` | POST |
| `/api/mcp` | GET, POST |
| `/api/memories` | GET, POST, DELETE |
| `/api/observability/snapshot` | GET |
| `/api/orchestrator/run` | POST |
| `/api/previews/[id]` | GET, DELETE |
| `/api/previews` | GET, POST |
| `/api/projects` | GET, POST, DELETE |
| `/api/tools/brand-snapshot` | POST |
| `/api/tools/doc-export` | POST |
| `/api/tools/doc-structure` | POST |
| `/api/tools/image-generate` | POST |
| `/api/tools/marketing-run` | POST |
| `/api/tools/parse-file` | POST |
| `/api/tools/rag-chat` | POST |
| `/api/tools/rag-embed` | POST |
| `/api/tools/rag-leads` | GET, POST |
| `/api/tools/rag-search` | POST |
| `/api/tools/rag-sync` | POST |
| `/api/tools/rag-url` | POST |
| `/api/tools/rag-widget-chat` | OPTIONS, POST |
| `/api/tools/rag-widgets` | GET, POST, DELETE |
| `/api/tools/rag-workspaces` | GET, POST, DELETE |
| `/api/tools/seo-snapshot` | POST |
| `/api/tools/url-inspector` | POST |
| `/api/tools/voice-transcribe` | POST |
| `/api/tools/voice-tts` | POST |
| `/api/webhooks/whatsapp-rag` | GET, POST |
| `/api/workflows/defs` | GET, POST |
| `/api/workflows/run` | POST |
| `/api/workflows/runs` | GET, PATCH |
| `/api/workspaces/[workspaceId]/audit` | GET |
| `/api/workspaces/[workspaceId]/members` | GET, POST, DELETE |
| `/api/workspaces/[workspaceId]/metrics` | GET |
| `/api/workspaces/[workspaceId]` | GET, PATCH |
| `/api/workspaces` | GET, POST |

## FastAPI router paths

Paths are relative to each router mount.

| Method and router path | Source |
| --- | --- |
| `POST /extract-site` | `backend/app/routers/demo.py` |
| `POST /generate-demo` | `backend/app/routers/demo.py` |
| `POST /export-doc` | `backend/app/routers/doc_studio.py` |
| `POST /parse-file` | `backend/app/routers/file_parser.py` |
| `GET /health` | `backend/app/routers/health.py` |
| `GET /tts/voices` | `backend/app/routers/voice.py` |
| `POST /tts` | `backend/app/routers/voice.py` |

## Registered orchestrator templates

| ID | Name |
| --- | --- |
| `business-research` | Business Research Agent |
| `customer-support` | Customer Support Agent |
| `sales-assistant` | Sales Assistant |
| `marketing-strategist` | Marketing Strategist |
| `document-analysis` | Document Analysis Agent |
| `software-dev-assistant` | Software Development Assistant |
| `seo-research-assistant` | SEO Research Assistant |
| `business-reporting` | Business Reporting Agent |
| `export-sales-assistant` | Export Sales Assistant |
| `knowledge-base-assistant` | Knowledge Base Assistant |
