import { z } from 'zod';
import { executeRegisteredTool, listRegisteredTools } from '@/lib/agent/tools/registry';
import { BRAND } from '@/data/siteData';

export const MCP_PROTOCOL_VERSION = '2026-07-28';
export const SUPPORTED_MCP_PROTOCOL_VERSIONS = ['2026-07-28', '2025-11-25', '2025-03-26'] as const;
const MAX_MCP_BATCH_SIZE = 10;
export const MCP_SERVER_INFO = {
  name: 'astras-ai-mcp',
  title: 'Astras AI Stateless MCP Server',
  version: '1.0.0',
  protocolVersion: MCP_PROTOCOL_VERSION,
};

const jsonRpcRequestSchema = z.object({
  jsonrpc: z.literal('2.0'),
  id: z.union([z.string(), z.number(), z.null()]).optional(),
  method: z.string().min(1).max(80),
  params: z.record(z.string(), z.unknown()).optional(),
});

const MCP_RESOURCES = [
  {
    uri: 'astras://info/brand',
    name: 'Astras AI Brand Overview',
    mimeType: 'application/json',
    description: 'Public read-only brand and platform capability metadata.',
  },
  {
    uri: 'astras://policy/zero-cost',
    name: 'Zero-Cost Inference Policy',
    mimeType: 'application/json',
    description: 'Read-only summary of Astras AI free-only model enforcement.',
  },
] as const;

const MCP_PROMPTS = [
  {
    name: 'site_audit_brief',
    description: 'Structured template for summarizing a technical SEO and claim-evidence check.',
    arguments: [{ name: 'url', description: 'Public website URL', required: true }],
  },
  {
    name: 'lead_qualification_summary',
    description: 'Template for summarizing a prospect brief and recommended AI workflow.',
    arguments: [{ name: 'industry', description: 'Prospect industry', required: true }],
  },
] as const;

function toJsonSchemaSafe(schema: z.ZodTypeAny): Record<string, unknown> {
  try {
    return z.toJSONSchema(schema) as Record<string, unknown>;
  } catch {
    return { type: 'object' };
  }
}

function rpcOk(id: string | number | null | undefined, result: unknown) {
  return { jsonrpc: '2.0' as const, id: id ?? null, result };
}

function rpcError(
  id: string | number | null | undefined,
  code: number,
  message: string,
  data?: unknown
) {
  return {
    jsonrpc: '2.0' as const,
    id: id ?? null,
    error: { code, message, ...(data !== undefined ? { data } : {}) },
  };
}

/**
 * Stateless MCP (2026-07-28 spec) JSON-RPC 2.0 dispatcher with zero Redis/session state.
 * Unauthenticated callers may only discover and invoke zero-cost, read-only public tools.
 * Supports notifications (HTTP 202), bounded batch arrays (max 10), and prompt arg interpolation.
 */
export async function handleMcpJsonRpc(
  rawBody: unknown,
  ctx: { requestId: string; userId?: string; signal?: AbortSignal; protocolVersion?: string }
): Promise<{ status: number; body: unknown }> {
  if (Array.isArray(rawBody)) {
    if (rawBody.length === 0 || rawBody.length > MAX_MCP_BATCH_SIZE) {
      return {
        status: 400,
        body: rpcError(null, -32600, `Batch size must be between 1 and ${MAX_MCP_BATCH_SIZE}.`),
      };
    }
    const responses: Record<string, unknown>[] = [];
    for (const item of rawBody) {
      const res = await dispatchSingleMcpMessage(item, ctx);
      if (res.body !== null) responses.push(res.body);
    }
    if (responses.length === 0) return { status: 202, body: null };
    return { status: 200, body: responses };
  }
  return dispatchSingleMcpMessage(rawBody, ctx);
}

async function dispatchSingleMcpMessage(
  rawBody: unknown,
  ctx: { requestId: string; userId?: string; signal?: AbortSignal; protocolVersion?: string }
): Promise<{ status: number; body: Record<string, unknown> | null }> {
  const parsed = jsonRpcRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return { status: 400, body: rpcError(null, -32600, 'Invalid JSON-RPC 2.0 request.') };
  }

  const { id, method, params } = parsed.data;
  // JSON-RPC 2.0 notifications omit `id` (e.g. notifications/initialized, notifications/cancelled).
  if (id === undefined || method.startsWith('notifications/')) {
    return { status: 202, body: null };
  }
  const exposedTools = listRegisteredTools({
    mcpOnly: true,
    zeroCostOnly: !ctx.userId,
  });

  switch (method) {
    case 'initialize':
    case 'server/discover': {
      const negotiatedVersion =
        ctx.protocolVersion &&
        SUPPORTED_MCP_PROTOCOL_VERSIONS.includes(
          ctx.protocolVersion as (typeof SUPPORTED_MCP_PROTOCOL_VERSIONS)[number]
        )
          ? ctx.protocolVersion
          : MCP_PROTOCOL_VERSION;
      return {
        status: 200,
        body: rpcOk(id, {
          protocolVersion: negotiatedVersion,
          serverInfo: { ...MCP_SERVER_INFO, protocolVersion: negotiatedVersion },
          stateless: true,
          capabilities: {
            tools: { listChanged: false },
            resources: { listChanged: false },
            prompts: { listChanged: false },
          },
        }),
      };
    }

    case 'ping':
      return { status: 200, body: rpcOk(id, {}) };

    case 'tools/list':
      return {
        status: 200,
        body: rpcOk(id, {
          tools: exposedTools.map((t) => ({
            name: t.id,
            title: t.title,
            description: t.description,
            inputSchema: toJsonSchemaSafe(t.inputSchema),
            annotations: {
              readOnlyHint: t.sideEffect === 'read',
              costTier: t.costTier,
              requiresAuth: t.requiresAuth,
            },
          })),
        }),
      };

    case 'tools/call': {
      const toolName = typeof params?.name === 'string' ? params.name.trim() : '';
      const toolArgs = params?.arguments ?? {};
      const allowed = exposedTools.some((t) => t.id === toolName);
      if (!allowed) {
        return {
          status: 200,
          body: rpcOk(id, {
            isError: true,
            content: [{ type: 'text', text: 'Tool is not exposed or requires authentication.' }],
          }),
        };
      }
      const result = await executeRegisteredTool(toolName, toolArgs, {
        requestId: ctx.requestId,
        userId: ctx.userId,
        signal: ctx.signal,
      });
      if (!result.ok) {
        return {
          status: 200,
          body: rpcOk(id, {
            isError: true,
            content: [{ type: 'text', text: result.error || 'Tool call failed.' }],
          }),
        };
      }
      return {
        status: 200,
        body: rpcOk(id, {
          isError: false,
          content: [{ type: 'text', text: JSON.stringify(result.data) }],
          _meta: { tokensUsed: result.tokensUsed, latencyMs: result.latencyMs },
        }),
      };
    }

    case 'resources/list':
      return { status: 200, body: rpcOk(id, { resources: MCP_RESOURCES }) };

    case 'resources/read': {
      const uri = typeof params?.uri === 'string' ? params.uri : '';
      if (uri === 'astras://info/brand') {
        return {
          status: 200,
          body: rpcOk(id, {
            contents: [
              {
                uri,
                mimeType: 'application/json',
                text: JSON.stringify({
                  name: BRAND.name,
                  badge: BRAND.badge,
                  location: BRAND.location,
                }),
              },
            ],
          }),
        };
      }
      if (uri === 'astras://policy/zero-cost') {
        return {
          status: 200,
          body: rpcOk(id, {
            contents: [
              {
                uri,
                mimeType: 'application/json',
                text: JSON.stringify({
                  freeOnlyDefault: true,
                  autoPaidFallback: false,
                  publicMcpTools: 'zero-cost read-only only',
                }),
              },
            ],
          }),
        };
      }
      return { status: 200, body: rpcError(id, -32002, 'Resource not found.') };
    }

    case 'prompts/list':
      return { status: 200, body: rpcOk(id, { prompts: MCP_PROMPTS }) };

    case 'prompts/get': {
      const name = typeof params?.name === 'string' ? params.name : '';
      const prompt = MCP_PROMPTS.find((p) => p.name === name);
      if (!prompt) {
        return { status: 200, body: rpcError(id, -32602, 'Prompt template not found.') };
      }
      const argsObj =
        params?.arguments &&
        typeof params.arguments === 'object' &&
        !Array.isArray(params.arguments)
          ? (params.arguments as Record<string, unknown>)
          : {};
      const missing = prompt.arguments.filter(
        (arg) =>
          arg.required &&
          (typeof argsObj[arg.name] !== 'string' || !String(argsObj[arg.name]).trim())
      );
      if (missing.length > 0 && Object.keys(argsObj).length > 0) {
        return {
          status: 200,
          body: rpcError(
            id,
            -32602,
            `Missing required prompt argument(s): ${missing.map((m) => m.name).join(', ')}`
          ),
        };
      }
      const argSummary = prompt.arguments
        .map((arg) => {
          const val =
            typeof argsObj[arg.name] === 'string'
              ? String(argsObj[arg.name]).trim().slice(0, 200)
              : '';
          return val ? `${arg.name}: ${val}` : null;
        })
        .filter(Boolean)
        .join('; ');
      return {
        status: 200,
        body: rpcOk(id, {
          description: prompt.description,
          messages: [
            {
              role: 'user',
              content: {
                type: 'text',
                text: argSummary
                  ? `Use template "${prompt.name}" (${argSummary}): provide a concise, grounded executive brief with citations and explicit caveats.`
                  : `Use template "${prompt.name}": provide a concise, grounded executive brief with citations and explicit caveats.`,
              },
            },
          ],
        }),
      };
    }

    default:
      return { status: 200, body: rpcError(id, -32601, `Method not found: ${method}`) };
  }
}
