import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireActiveUser } from '@/lib/auth/authorize';
import {
  countUserRagWorkspaces,
  deleteRagWorkspace,
  listUserRagWorkspaces,
  upsertRagWorkspace,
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

export const runtime = 'nodejs';

const createSchema = z.object({
  name: z.string().trim().min(1).max(60),
  workspaceId: z.string().trim().max(80).optional(),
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
    const workspaces = await listUserRagWorkspaces(auth.user.uid);
    return NextResponse.json({ workspaces }, { headers: { 'Cache-Control': 'no-store' } });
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
    if (!parsed.data.workspaceId) {
      const cap = isAdmin ? 50 : user.plan === 'pro' ? 15 : 3;
      const existingCount = await countUserRagWorkspaces(user.uid);
      if (existingCount >= cap) {
        return NextResponse.json(
          { error: `Workspace limit reached (${cap} max on your current plan).` },
          { status: 403 }
        );
      }
    }

    const workspace = await upsertRagWorkspace({
      userId: user.uid,
      name: parsed.data.name,
      workspaceId: parsed.data.workspaceId,
      isAdmin,
    });
    return NextResponse.json({ workspace }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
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
    const deleted = await deleteRagWorkspace(auth.user.uid, workspaceId, isAdmin);
    if (!deleted) {
      return NextResponse.json({ error: 'Workspace not found.' }, { status: 404 });
    }
    return NextResponse.json({ deleted: true }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'Could not delete workspace.' }, { status: 503 });
  }
}
