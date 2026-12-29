# Phase 0 source boundary matrix

This static screen identifies route entry points, visible controls and known provider endpoints. A blank control means no direct textual match in that file. Shared middleware and indirect calls require source review. Counts cover the current working tree, including new V4.2 files.

| Directory | Files inventoried |
| --- | ---: |
| `.github` | 3 |
| `backend` | 40 |
| `scripts` | 3 |
| `src` | 331 |
| `tests` | 60 |

## Next.js handlers (61)

| Route | Methods | Direct control signals |
| --- | --- | --- |
| `/api/account/activity` | GET | Active user, Rate limit |
| `/api/account/profile` | PATCH | Active user, Origin, Body limit, Rate limit |
| `/api/account` | DELETE | Origin, Rate limit |
| `/api/admin/logs` | GET | Active user, Rate limit |
| `/api/admin/overview` | GET | Active user, Rate limit |
| `/api/admin/settings` | GET, PATCH | Active user, Origin, Body limit, Rate limit |
| `/api/admin/users` | GET, PATCH | Active user, Origin, Body limit, Rate limit |
| `/api/agent/run` | POST | Session, Origin, Body limit, Rate limit, Fail closed |
| `/api/agent/skills` | GET | Session, Rate limit |
| `/api/agents` | GET, POST, PATCH | Active user, Origin, Body limit, Rate limit |
| `/api/approvals/[runId]/decision` | POST | Active user, Origin, Body limit, Rate limit, Fail closed |
| `/api/ask` | POST | Session, Origin, Body limit |
| `/api/auth/session` | GET, POST, DELETE | Session, Origin, Body limit, Rate limit |
| `/api/brain` | POST | Active user, Origin, Body limit, Rate limit, Fail closed |
| `/api/contact` | POST | Origin, Body limit, Rate limit |
| `/api/conversations/[conversationId]/messages` | GET, POST | Active user, Origin, Body limit, Rate limit, Fail closed |
| `/api/conversations` | GET, POST, DELETE | Active user, Origin, Body limit, Rate limit, Fail closed |
| `/api/demo/fetch-reference` | POST | Session, Origin, Body limit, Rate limit |
| `/api/evals/run` | POST | Active user, Origin, Body limit, Rate limit, Fail closed |
| `/api/gateway/chat` | POST | Active user, Origin, Body limit, Rate limit, Fail closed |
| `/api/gateway/models` | GET | Review indirect or public entry |
| `/api/gateway/stream` | POST | Active user, Origin, Body limit, Rate limit, Fail closed |
| `/api/generate-demo` | POST | Session, Origin, Body limit |
| `/api/health` | GET | Rate limit |
| `/api/jobs/whatsapp-process` | POST | Body limit |
| `/api/mcp/client` | POST | Active user, Origin, Body limit, Rate limit, Fail closed |
| `/api/mcp` | GET, POST | Session, Origin, Body limit, Rate limit, Fail closed |
| `/api/memories` | GET, POST, DELETE | Active user, Origin, Body limit, Rate limit, Fail closed |
| `/api/observability/snapshot` | GET | Active user |
| `/api/orchestrator/run` | POST | Active user, Origin, Body limit, Rate limit, Fail closed |
| `/api/previews/[id]` | GET, DELETE | Active user, Origin, Rate limit |
| `/api/previews` | GET, POST | Active user, Origin, Body limit, Rate limit |
| `/api/projects` | GET, POST, DELETE | Active user, Origin, Body limit, Rate limit, Fail closed |
| `/api/tools/brand-snapshot` | POST | Active user, Origin, Body limit, Rate limit |
| `/api/tools/doc-export` | POST | Session, Origin, Body limit, Rate limit, Fail closed |
| `/api/tools/doc-structure` | POST | Active user, Origin, Body limit, Rate limit |
| `/api/tools/image-generate` | POST | Active user, Origin, Body limit, Rate limit |
| `/api/tools/marketing-run` | POST | Active user, Origin, Body limit, Rate limit |
| `/api/tools/parse-file` | POST | Active user, Session, Origin, Rate limit, Fail closed |
| `/api/tools/rag-chat` | POST | Active user, Origin, Body limit, Rate limit |
| `/api/tools/rag-embed` | POST | Active user, Origin, Body limit, Rate limit, Fail closed |
| `/api/tools/rag-leads` | GET, POST | Active user, Origin, Body limit, Rate limit, Fail closed |
| `/api/tools/rag-search` | POST | Active user, Origin, Body limit, Rate limit, Fail closed |
| `/api/tools/rag-sync` | POST | Active user, Origin, Body limit, Rate limit, Fail closed |
| `/api/tools/rag-url` | POST | Session, Origin, Body limit, Rate limit, Fail closed |
| `/api/tools/rag-widget-chat` | OPTIONS, POST | Body limit, Rate limit, Fail closed |
| `/api/tools/rag-widgets` | GET, POST, DELETE | Active user, Origin, Body limit, Rate limit |
| `/api/tools/rag-workspaces` | GET, POST, DELETE | Active user, Origin, Body limit, Rate limit |
| `/api/tools/seo-snapshot` | POST | Session, Origin, Body limit, Rate limit |
| `/api/tools/url-inspector` | POST | Session, Origin, Body limit, Rate limit |
| `/api/tools/voice-transcribe` | POST | Active user, Origin, Rate limit |
| `/api/tools/voice-tts` | POST | Active user, Origin, Body limit, Rate limit |
| `/api/webhooks/whatsapp-rag` | GET, POST | Body limit |
| `/api/workflows/defs` | GET, POST | Active user, Origin, Body limit, Rate limit, Fail closed |
| `/api/workflows/run` | POST | Active user, Origin, Body limit, Rate limit, Fail closed |
| `/api/workflows/runs` | GET, PATCH | Active user, Origin, Body limit, Rate limit, Fail closed |
| `/api/workspaces/[workspaceId]/audit` | GET | Active user |
| `/api/workspaces/[workspaceId]/members` | GET, POST, DELETE | Active user, Origin, Body limit, Rate limit, Fail closed |
| `/api/workspaces/[workspaceId]/metrics` | GET | Active user |
| `/api/workspaces/[workspaceId]` | GET, PATCH | Active user, Origin, Body limit, Rate limit, Fail closed |
| `/api/workspaces` | GET, POST | Active user, Origin, Body limit, Rate limit, Fail closed |

## Direct provider files (17)

| Path | Direct admission signals |
| --- | --- |
| `backend/app/services/llm_providers.py` | is_approved_free_model |
| `src/app/api/gateway/stream/route.ts` | reserveModelCall |
| `src/app/api/tools/brand-snapshot/route.ts` | reserveProviderCall |
| `src/app/api/tools/doc-structure/route.ts` | reserveProviderCall |
| `src/app/api/tools/marketing-run/route.ts` | reserveProviderCall |
| `src/app/api/tools/parse-file/route.ts` | reserveProviderCall |
| `src/app/api/tools/rag-chat/route.ts` | reserveProviderCall |
| `src/app/api/tools/rag-embed/route.ts` | reserveProviderCall |
| `src/app/api/tools/rag-search/route.ts` | reserveProviderCall |
| `src/app/api/tools/rag-widget-chat/route.ts` | reserveModelCall, reserveProviderCall |
| `src/app/api/tools/voice-transcribe/route.ts` | reserveProviderCall |
| `src/lib/agent/imageGenerator.ts` | isApprovedFreeModel, reserveProviderCall |
| `src/lib/agent/llmRouter.ts` | reserveProviderCall |
| `src/lib/ai/gateway/execute.ts` | reserveModelCall |
| `src/lib/ai/responder.ts` | isApprovedFreeModel, reserveProviderCall |
| `src/lib/demo/providers.ts` | isApprovedFreeModel |
| `src/lib/whatsapp/handlers.ts` | reserveModelCall, reserveProviderCall |
