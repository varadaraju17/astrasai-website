import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireActiveUser } from '@/lib/auth/authorize';
import {
  forbiddenOriginResponse,
  isAllowedOrigin,
  payloadTooLargeResponse,
  rateLimitedResponse,
  readJsonWithLimit,
} from '@/lib/security/http';
import { checkRateLimit } from '@/lib/security/rateLimit';
import {
  bumpSavedAgentVersion,
  createSavedAgentConfig,
  exportAgentConfigJson,
  listSavedAgentConfigs,
  parseImportedAgentConfig,
  savedAgentInputSchema,
} from '@/lib/v4/agentConfigs';
import { isRoleAtLeast } from '@/lib/workspace/rbac';
import { getWorkspaceForMember } from '@/lib/workspace/store';

export const runtime = 'nodejs';

const patchAgentSchema = z.object({
  agentId: z.string().trim().min(1).max(80),
  workspaceId: z.string().trim().min(1).max(80).optional(),
  patch: savedAgentInputSchema.partial(),
});

export async function GET(req: Request) {
  const auth = await requireActiveUser(req);
  if ('response' in auth) return auth.response;

  const url = new URL(req.url);
  const workspaceId = url.searchParams.get('workspaceId')?.trim() || undefined;
  const exportId = url.searchParams.get('exportId')?.trim() || undefined;
  const isAdmin = auth.user.role === 'admin';

  if (workspaceId) {
    const summary = await getWorkspaceForMember(workspaceId, auth.user.uid, isAdmin);
    if (!summary) {
      return NextResponse.json({ error: 'Workspace not found.' }, { status: 404 });
    }
  }

  const agents = await listSavedAgentConfigs({ ownerUid: auth.user.uid, workspaceId });
  if (exportId) {
    const found = agents.find((a) => a.id === exportId);
    if (!found) {
      return NextResponse.json({ error: 'Agent config not found.' }, { status: 404 });
    }
    return new NextResponse(exportAgentConfigJson(found), {
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      },
    });
  }

  return NextResponse.json({ agents }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
  const auth = await requireActiveUser(req);
  if ('response' in auth) return auth.response;

  const rl = await checkRateLimit('v4-agents-write', auth.user.uid, 30, 60, req.signal);
  if (!rl.ok) return rateLimitedResponse('Too many agent mutations.', rl.retryAfter);

  const body = await readJsonWithLimit(req, 32_768);
  if (!body.ok) {
    return body.reason === 'too_large'
      ? payloadTooLargeResponse()
      : NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const payload = (body.data ?? {}) as Record<string, unknown>;
  const workspaceId =
    typeof payload.workspaceId === 'string' && payload.workspaceId.trim()
      ? payload.workspaceId.trim()
      : undefined;

  if (workspaceId) {
    const summary = await getWorkspaceForMember(
      workspaceId,
      auth.user.uid,
      auth.user.role === 'admin'
    );
    if (!summary) {
      return NextResponse.json({ error: 'Workspace not found.' }, { status: 404 });
    }
    if (!isRoleAtLeast(summary.role, 'editor')) {
      return NextResponse.json(
        { error: 'Workspace viewers cannot create agents.' },
        { status: 403 }
      );
    }
  }

  let input: z.infer<typeof savedAgentInputSchema>;
  if (typeof payload.importJson === 'string') {
    const imported = parseImportedAgentConfig(payload.importJson);
    if (!imported.ok) {
      return NextResponse.json({ error: imported.error }, { status: 400 });
    }
    input = imported.data;
  } else {
    const parsed = savedAgentInputSchema.safeParse(payload);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid agent configuration.' }, { status: 400 });
    }
    input = parsed.data;
  }

  try {
    const agent = await createSavedAgentConfig({
      ownerUid: auth.user.uid,
      workspaceId,
      input,
    });
    return NextResponse.json({ agent }, { status: 201, headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Could not save agent.' },
      { status: 400 }
    );
  }
}

export async function PATCH(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
  const auth = await requireActiveUser(req);
  if ('response' in auth) return auth.response;

  const body = await readJsonWithLimit(req, 32_768);
  if (!body.ok) {
    return body.reason === 'too_large'
      ? payloadTooLargeResponse()
      : NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const parsed = patchAgentSchema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid agent version update.' }, { status: 400 });
  }

  if (parsed.data.workspaceId) {
    const summary = await getWorkspaceForMember(
      parsed.data.workspaceId,
      auth.user.uid,
      auth.user.role === 'admin'
    );
    if (!summary) {
      return NextResponse.json({ error: 'Workspace not found.' }, { status: 404 });
    }
    if (!isRoleAtLeast(summary.role, 'editor')) {
      return NextResponse.json(
        { error: 'Workspace viewers cannot update agents.' },
        { status: 403 }
      );
    }
  }

  try {
    const updated = await bumpSavedAgentVersion({
      agentId: parsed.data.agentId,
      actorUid: auth.user.uid,
      workspaceId: parsed.data.workspaceId,
      patch: parsed.data.patch,
    });
    if (!updated) {
      return NextResponse.json({ error: 'Agent config not found.' }, { status: 404 });
    }
    return NextResponse.json({ agent: updated }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Invalid agent update.' },
      { status: 400 }
    );
  }
}
