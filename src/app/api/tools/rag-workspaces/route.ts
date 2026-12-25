import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireActiveUser } from '@/lib/auth/authorize';
import {
  deleteRagWorkspace,
  listUserRagWorkspaces,
  upsertRagWorkspace,
} from '@/lib/agent/rag/firestoreVectorStore';
import {
  forbiddenOriginResponse,
  isAllowedOrigin,
  payloadTooLargeResponse,
  readJsonWithLimit,
} from '@/lib/security/http';

export const runtime = 'nodejs';

const createSchema = z.object({
  name: z.string().trim().min(1).max(60),
  workspaceId: z.string().trim().max(80).optional(),
});

export async function GET(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
  const auth = await requireActiveUser(req);
  if (auth.response) return auth.response;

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
    const workspace = await upsertRagWorkspace({
      userId: auth.user.uid,
      name: parsed.data.name,
      workspaceId: parsed.data.workspaceId,
    });
    return NextResponse.json({ workspace }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'Could not save cloud workspace.' }, { status: 503 });
  }
}

export async function DELETE(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
  const auth = await requireActiveUser(req);
  if (auth.response) return auth.response;

  const workspaceId = new URL(req.url).searchParams.get('id')?.trim() || '';
  if (!workspaceId || workspaceId.length > 80) {
    return NextResponse.json({ error: 'Missing workspace id.' }, { status: 400 });
  }

  try {
    const deleted = await deleteRagWorkspace(auth.user.uid, workspaceId);
    if (!deleted) {
      return NextResponse.json({ error: 'Workspace not found.' }, { status: 404 });
    }
    return NextResponse.json({ deleted: true }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'Could not delete workspace.' }, { status: 503 });
  }
}
