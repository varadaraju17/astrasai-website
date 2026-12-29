import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireActiveUser } from '@/lib/auth/authorize';
import {
  deleteRagWorkspace,
  getRagWorkspaceById,
  listUserRagWorkspaces,
  upsertRagWorkspace,
  WorkspaceLimitError,
  WorkspaceNotFoundError,
} from '@/lib/agent/rag/firestoreVectorStore';
import {
  forbiddenOriginResponse,
  isAllowedOrigin,
  payloadTooLargeResponse,
  rateLimitedResponse,
  readJsonWithLimit,
} from '@/lib/security/http';
import { checkRateLimit } from '@/lib/security/rateLimit';
import { getSystemSettings, isSkillEnabled } from '@/lib/system/settings';
import { appendWorkspaceAuditLog } from '@/lib/workspace/auditLog';
import { isRoleAtLeast } from '@/lib/workspace/rbac';
import { getWorkspaceForMember } from '@/lib/workspace/store';

export const runtime = 'nodejs';

const createSchema = z.object({
  name: z.string().trim().min(1).max(60),
  workspaceId: z.string().trim().max(80).optional(),
  enterpriseWorkspaceId: z.string().trim().min(1).max(80).optional(),
});

async function assertRagEnabled(isAdmin: boolean): Promise<NextResponse | null> {
  try {
    const settings = await getSystemSettings();
    if (!isSkillEnabled(settings, 'rag_sandbox') && !isAdmin) {
      return NextResponse.json(
        { error: 'Cloud workspaces are currently paused.' },
        { status: 503 }
      );
    }
    return null;
  } catch {
    return NextResponse.json({ error: 'Tool settings unavailable.' }, { status: 503 });
  }
}

export async function GET(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
  const auth = await requireActiveUser(req);
  if (auth.response) return auth.response;
  const isAdmin = auth.user.role === 'admin';

  const disabled = await assertRagEnabled(isAdmin);
  if (disabled) return disabled;

  const limit = await checkRateLimit('rag-ws-read', auth.user.uid, 60, 60, req.signal);
  if (!limit.ok) {
    return rateLimitedResponse(
      'Too many workspace requests. Please wait a moment.',
      limit.retryAfter
    );
  }

  try {
    const enterpriseWorkspaceId =
      new URL(req.url).searchParams.get('enterpriseWorkspaceId')?.trim() || undefined;
    if (enterpriseWorkspaceId) {
      if (enterpriseWorkspaceId.length > 80 || enterpriseWorkspaceId.includes('/')) {
        return NextResponse.json({ error: 'Invalid enterprise workspace id.' }, { status: 400 });
      }
      const summary = await getWorkspaceForMember(enterpriseWorkspaceId, auth.user.uid, isAdmin);
      if (!summary) {
        return NextResponse.json({ error: 'Workspace not found.' }, { status: 404 });
      }
      const workspaces = await listUserRagWorkspaces(auth.user.uid, { enterpriseWorkspaceId });
      return NextResponse.json({ workspaces }, { headers: { 'Cache-Control': 'no-store' } });
    }
    const workspaces = await listUserRagWorkspaces(auth.user.uid);
    const linkedIds = [
      ...new Set(
        workspaces.flatMap(({ enterpriseWorkspaceId }) =>
          enterpriseWorkspaceId && !enterpriseWorkspaceId.includes('/')
            ? [enterpriseWorkspaceId]
            : []
        )
      ),
    ];
    const memberships = await Promise.all(
      linkedIds.map(async (id) => ({
        id,
        member: await getWorkspaceForMember(id, auth.user.uid, isAdmin),
      }))
    );
    const allowed = new Set(memberships.filter(({ member }) => member).map(({ id }) => id));
    const visible = workspaces.filter(
      ({ enterpriseWorkspaceId }) => !enterpriseWorkspaceId || allowed.has(enterpriseWorkspaceId)
    );
    return NextResponse.json({ workspaces: visible }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'Could not load cloud workspaces.' }, { status: 503 });
  }
}

export async function POST(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
  const auth = await requireActiveUser(req);
  if (auth.response) return auth.response;
  const { user } = auth;
  const isAdmin = user.role === 'admin';

  const disabled = await assertRagEnabled(isAdmin);
  if (disabled) return disabled;

  const rate = await checkRateLimit('rag-ws-write', user.uid, 20, 60, req.signal);
  if (!rate.ok) {
    return rateLimitedResponse(
      'Too many workspace updates. Please wait a moment.',
      rate.retryAfter
    );
  }

  const body = await readJsonWithLimit(req, 4096);
  if (!body.ok) {
    return body.reason === 'too_large'
      ? payloadTooLargeResponse()
      : NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const parsed = createSchema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Enter a workspace name (1–60 chars).' }, { status: 400 });
  }

  try {
    let linkedEntId = parsed.data.enterpriseWorkspaceId;
    let derivedOrgId: string | undefined;
    let allowLinkedWorkspaceMember = false;

    if (parsed.data.workspaceId) {
      const existing = await getRagWorkspaceById(parsed.data.workspaceId);
      if (existing?.enterpriseWorkspaceId) {
        if (linkedEntId && linkedEntId !== existing.enterpriseWorkspaceId) {
          return NextResponse.json(
            { error: 'Cannot re-link a knowledge base to another workspace.' },
            { status: 403 }
          );
        }
        linkedEntId = existing.enterpriseWorkspaceId;
      }
    }

    if (linkedEntId) {
      const summary = await getWorkspaceForMember(linkedEntId, user.uid, isAdmin);
      if (!summary) {
        return NextResponse.json({ error: 'Enterprise workspace not found.' }, { status: 404 });
      }
      if (!isRoleAtLeast(summary.role, 'editor')) {
        return NextResponse.json(
          { error: 'Workspace viewers cannot modify knowledge bases.' },
          { status: 403 }
        );
      }
      derivedOrgId = summary.workspace.orgId;
      allowLinkedWorkspaceMember = true;
    }

    const maxWorkspaces = parsed.data.workspaceId
      ? undefined
      : isAdmin
        ? 50
        : user.plan === 'pro'
          ? 15
          : 3;

    const workspace = await upsertRagWorkspace({
      userId: user.uid,
      name: parsed.data.name,
      workspaceId: parsed.data.workspaceId,
      enterpriseWorkspaceId: linkedEntId,
      orgId: derivedOrgId,
      allowLinkedWorkspaceMember,
      isAdmin,
      maxWorkspaces,
    });

    if (linkedEntId && derivedOrgId) {
      await appendWorkspaceAuditLog({
        orgId: derivedOrgId,
        workspaceId: linkedEntId,
        actorUid: user.uid,
        actorEmail: user.email || '',
        action: parsed.data.workspaceId ? 'rag.workspace.updated' : 'rag.workspace.created',
        target: workspace.id,
        details: `Knowledge base "${workspace.name}" saved.`,
      });
    }

    return NextResponse.json({ workspace }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    if (err instanceof WorkspaceLimitError) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    if (err instanceof WorkspaceNotFoundError) {
      return NextResponse.json({ error: 'Workspace not found.' }, { status: 404 });
    }
    return NextResponse.json({ error: 'Could not save cloud workspace.' }, { status: 503 });
  }
}

export async function DELETE(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
  const auth = await requireActiveUser(req);
  if (auth.response) return auth.response;
  const isAdmin = auth.user.role === 'admin';

  const disabled = await assertRagEnabled(isAdmin);
  if (disabled) return disabled;

  const rate = await checkRateLimit('rag-ws-del', auth.user.uid, 15, 60, req.signal);
  if (!rate.ok) {
    return rateLimitedResponse('Too many delete requests. Please wait a moment.', rate.retryAfter);
  }

  const workspaceId = new URL(req.url).searchParams.get('id')?.trim() || '';
  if (!workspaceId || workspaceId.length > 80) {
    return NextResponse.json({ error: 'Missing workspace id.' }, { status: 400 });
  }

  try {
    const existing = await getRagWorkspaceById(workspaceId);
    let allowLinkedWorkspaceMember = false;
    let linkedOrgId: string | undefined;
    if (existing?.enterpriseWorkspaceId) {
      const summary = await getWorkspaceForMember(
        existing.enterpriseWorkspaceId,
        auth.user.uid,
        isAdmin
      );
      if (!summary) {
        return NextResponse.json({ error: 'Workspace not found.' }, { status: 404 });
      }
      if (!isRoleAtLeast(summary.role, 'editor')) {
        return NextResponse.json(
          { error: 'Workspace viewers cannot delete knowledge bases.' },
          { status: 403 }
        );
      }
      allowLinkedWorkspaceMember = true;
      linkedOrgId = summary.workspace.orgId;
    }

    const deleted = await deleteRagWorkspace(
      auth.user.uid,
      workspaceId,
      isAdmin,
      allowLinkedWorkspaceMember
    );
    if (!deleted) {
      return NextResponse.json({ error: 'Workspace not found.' }, { status: 404 });
    }
    if (existing?.enterpriseWorkspaceId && linkedOrgId) {
      await appendWorkspaceAuditLog({
        orgId: linkedOrgId,
        workspaceId: existing.enterpriseWorkspaceId,
        actorUid: auth.user.uid,
        actorEmail: auth.user.email || '',
        action: 'rag.workspace.deleted',
        target: workspaceId,
        details: `Knowledge base "${existing.name}" deleted.`,
      });
    }
    return NextResponse.json({ deleted: true }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'Could not delete workspace.' }, { status: 503 });
  }
}
