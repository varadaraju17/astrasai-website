import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireActiveUser } from '@/lib/auth/authorize';
import { callAllowlistedMcpServer } from '@/lib/agent/mcp/client';
import {
  forbiddenOriginResponse,
  isAllowedOrigin,
  payloadTooLargeResponse,
  rateLimitedResponse,
  readJsonWithLimit,
} from '@/lib/security/http';
import { checkRateLimit } from '@/lib/security/rateLimit';
import { isRoleAtLeast } from '@/lib/workspace/rbac';
import { getWorkspaceForMember } from '@/lib/workspace/store';

export const runtime = 'nodejs';
export const maxDuration = 15;

const mcpClientSchema = z.object({
  endpointUrl: z.string().url().max(300),
  method: z.enum(['tools/list', 'tools/call']),
  mcpParams: z.record(z.string(), z.unknown()).optional(),
  workspaceId: z.string().trim().min(1).max(80).optional(),
  approved: z.boolean().default(false),
});

function getAllowedMcpOrigins(): string[] {
  const raw = process.env.MCP_ALLOWED_ORIGINS ?? '';
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export async function POST(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
  const auth = await requireActiveUser(req);
  if ('response' in auth) return auth.response;

  const isAdmin = auth.user.role === 'admin';
  const rl = await checkRateLimit('mcp-client', auth.user.uid, 20, 60, req.signal, {
    failClosed: true,
  });
  if (!rl.ok) return rateLimitedResponse('MCP client rate limit reached.', rl.retryAfter);

  const body = await readJsonWithLimit(req, 32_768);
  if (!body.ok) {
    return body.reason === 'too_large'
      ? payloadTooLargeResponse()
      : NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const parsed = mcpClientSchema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid MCP client request.' }, { status: 400 });
  }

  if (parsed.data.workspaceId) {
    const summary = await getWorkspaceForMember(parsed.data.workspaceId, auth.user.uid, isAdmin);
    if (!summary) {
      return NextResponse.json({ error: 'Workspace not found.' }, { status: 404 });
    }
    if (!isRoleAtLeast(summary.role, 'editor')) {
      return NextResponse.json(
        { error: 'Workspace viewers cannot invoke remote MCP servers.' },
        { status: 403 }
      );
    }
  } else if (!isAdmin) {
    return NextResponse.json(
      { error: 'Remote MCP client requires an authorized workspace or admin role.' },
      { status: 403 }
    );
  }

  if (parsed.data.method === 'tools/call' && !parsed.data.approved) {
    return NextResponse.json(
      {
        error: 'Human approval confirmation required before invoking external MCP tools/call.',
        requiresApproval: true,
      },
      { status: 409 }
    );
  }

  const allowedOrigins = getAllowedMcpOrigins();
  const result = await callAllowlistedMcpServer({
    endpointUrl: parsed.data.endpointUrl,
    allowedOrigins,
    method: parsed.data.method,
    mcpParams: parsed.data.mcpParams,
    signal: req.signal,
  });

  return NextResponse.json(result, {
    status: result.ok ? 200 : 400,
    headers: { 'Cache-Control': 'no-store' },
  });
}
