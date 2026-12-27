# Astras AI — Operations Guide

Complement to existing [OPERATIONS.md](file:///home/antigravity/varadaraju17/astrasai-website/docs/OPERATIONS.md).

## Daily / Weekly Checks

1. Inspect `/workspace/observability` for free-tier utilization (`>= 80%` soft warning, `>= 92%` hard stop).
2. Verify `freeOnlyMode` remains `true` (`ALLOW_PAID_INFERENCE=false`).
3. Confirm `distributedRedisConfigured` is `true` in staging/production (avoid per-instance local fallback).
4. Review `/admin` logs and workspace audit chain integrity (`GET /api/workspaces/[id]/audit`).
5. Run `npm test` (executes deterministic RAG evals + OWASP red-team regression suite at 0 LLM tokens).

## Feature Flag Controls

Enterprise modules ship safely dark via `DEFAULT_FEATURE_FLAGS` in `src/lib/system/settings.ts` (`workspace_os`, `playground`, `agent_studio`, `workflow_studio`, `mcp_hub`, `eval_studio`, `model_lab`, `security_lab`, `observability`, `dark_mode`). Platform Admins can test flagged routes before enabling globally.
