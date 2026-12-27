import { NextResponse } from 'next/server';
import { getOptionalAuthUser } from '@/lib/auth/session';
import {
  handleMcpJsonRpc,
  MCP_PROTOCOL_VERSION,
  MCP_SERVER_INFO,
  SUPPORTED_MCP_PROTOCOL_VERSIONS,
} from '@/lib/agent/mcp/server';
import { listRegisteredTools } from '@/lib/agent/tools/registry';
import {
  getClientIp,
  getRequestId,
  payloadTooLargeResponse,
  rateLimitedResponse,
  readJsonWithLimit,
} from '@/lib/security/http';
import { checkRateLimit } from '@/lib/security/rateLimit';

const MAX_MCP_BODY_BYTES = 256 * 1024;

export async function GET() {
  const publicTools = listRegisteredTools({ mcpOnly: true, zeroCostOnly: true }).map((t) => ({
    name: t.id,
    title: t.title,
    description: t.description,
    costTier: t.costTier,
    readOnly: t.sideEffect === 'read',
  }));
  return NextResponse.json(
    {
      ...MCP_SERVER_INFO,
      stateless: true,
      transport: 'streamable-http-jsonrpc',
      tools: publicTools,
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function POST(req: Request) {
  const protocolHeader = req.headers.get('mcp-protocol-version')?.trim();
  if (
    protocolHeader &&
    !SUPPORTED_MCP_PROTOCOL_VERSIONS.includes(
      protocolHeader as (typeof SUPPORTED_MCP_PROTOCOL_VERSIONS)[number]
    )
  ) {
    return NextResponse.json(
      {
        jsonrpc: '2.0',
        id: null,
        error: { code: -32000, message: `Unsupported Mcp-Protocol-Version: ${protocolHeader}` },
      },
      { status: 400 }
    );
  }

  const ip = getClientIp(req);
  const limit = await checkRateLimit('mcp-http', ip, 30, 60, req.signal, { failClosed: true });
  if (!limit.ok) {
    return rateLimitedResponse('Too many MCP requests. Please slow down.', limit.retryAfter);
  }

  const body = await readJsonWithLimit(req, MAX_MCP_BODY_BYTES);
  if (!body.ok) {
    return body.reason === 'too_large'
      ? payloadTooLargeResponse('MCP request payload exceeds 256 KB limit.')
      : NextResponse.json(
          {
            jsonrpc: '2.0',
            id: null,
            error: { code: -32700, message: 'Parse error: invalid JSON.' },
          },
          { status: 400 }
        );
  }

  const user = await getOptionalAuthUser(req).catch(() => null);
  const result = await handleMcpJsonRpc(body.data, {
    requestId: getRequestId(req),
    userId: user && !user.disabled ? user.uid : undefined,
    signal: req.signal,
  });

  if (result.status === 202 || result.body === null) {
    return new NextResponse(null, {
      status: 202,
      headers: {
        'Cache-Control': 'no-store',
        'Mcp-Protocol-Version': protocolHeader || MCP_PROTOCOL_VERSION,
      },
    });
  }

  return NextResponse.json(result.body, {
    status: result.status,
    headers: {
      'Cache-Control': 'no-store',
      'Mcp-Protocol-Version': protocolHeader || MCP_PROTOCOL_VERSION,
    },
  });
}
