import { NextResponse } from 'next/server';
import { getOptionalAuthUser } from '@/lib/auth/session';
import {
  handleMcpJsonRpc,
  MCP_PROTOCOL_VERSION,
  SUPPORTED_MCP_PROTOCOL_VERSIONS,
} from '@/lib/agent/mcp/server';
import {
  forbiddenOriginResponse,
  getClientIp,
  getRequestId,
  isAllowedOrigin,
  payloadTooLargeResponse,
  rateLimitedResponse,
  readJsonWithLimit,
} from '@/lib/security/http';
import { checkRateLimit } from '@/lib/security/rateLimit';

const MAX_MCP_BODY_BYTES = 256 * 1024;
const MAX_MCP_BATCH_RATE_UNITS = 10;

export async function GET() {
  return new NextResponse(null, {
    status: 405,
    headers: {
      Allow: 'POST',
      'Cache-Control': 'no-store',
    },
  });
}

export async function POST(req: Request) {
  if (req.headers.has('origin') && !isAllowedOrigin(req)) {
    return forbiddenOriginResponse('MCP request origin is not permitted.');
  }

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

  // Charge remaining units for JSON-RPC batches (1st unit already charged above)
  if (Array.isArray(body.data) && body.data.length > 1) {
    const extraUnits = Math.min(MAX_MCP_BATCH_RATE_UNITS, body.data.length) - 1;
    const batchLimit = await checkRateLimit('mcp-http', ip, 30, 60, req.signal, {
      failClosed: true,
      units: extraUnits,
    });
    if (!batchLimit.ok) {
      return rateLimitedResponse('Too many MCP requests. Please slow down.', batchLimit.retryAfter);
    }
  }

  const negotiatedVersion = protocolHeader || MCP_PROTOCOL_VERSION;
  const user = await getOptionalAuthUser(req).catch(() => null);
  const result = await handleMcpJsonRpc(body.data, {
    requestId: getRequestId(req),
    userId: user && !user.disabled ? user.uid : undefined,
    signal: req.signal,
    protocolVersion: negotiatedVersion,
  });

  if (result.status === 202 || result.body === null) {
    return new NextResponse(null, {
      status: 202,
      headers: {
        'Cache-Control': 'no-store',
        'Mcp-Protocol-Version': negotiatedVersion,
      },
    });
  }

  return NextResponse.json(result.body, {
    status: result.status,
    headers: {
      'Cache-Control': 'no-store',
      'Mcp-Protocol-Version': negotiatedVersion,
    },
  });
}
