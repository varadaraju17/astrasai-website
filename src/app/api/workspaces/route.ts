import { NextResponse } from 'next/server';
import { requireActiveUser } from '@/lib/auth/authorize';
import {
  forbiddenOriginResponse,
  isAllowedOrigin,
  payloadTooLargeResponse,
  rateLimitedResponse,
  readJsonWithLimit,
} from '@/lib/security/http';
import { checkRateLimit } from '@/lib/security/rateLimit';
import { createWorkspaceWithOrg, listUserWorkspaces } from '@/lib/workspace/store';
import { createWorkspaceSchema } from '@/lib/workspace/types';

export async function GET(req: Request) {
  const auth = await requireActiveUser(req);
  if ('response' in auth) return auth.response;

  try {
    const items = await listUserWorkspaces(auth.user.uid);
    return NextResponse.json({ workspaces: items }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'Unable to load workspaces.' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
  const auth = await requireActiveUser(req);
  if ('response' in auth) return auth.response;

  const limit = await checkRateLimit('ws-create', auth.user.uid, 10, 3600, req.signal, {
    failClosed: true,
  });
  if (!limit.ok) {
    return rateLimitedResponse('Too many workspaces created recently.', limit.retryAfter);
  }

  const body = await readJsonWithLimit(req, 4096);
  if (!body.ok) {
    return body.reason === 'too_large'
      ? payloadTooLargeResponse()
      : NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const parsed = createWorkspaceSchema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Provide a valid workspace name.' }, { status: 400 });
  }

  try {
    const created = await createWorkspaceWithOrg({
      ownerUid: auth.user.uid,
      ownerEmail: auth.user.email,
      orgName: parsed.data.orgName,
      name: parsed.data.name,
      description: parsed.data.description,
      confidentialOnly: parsed.data.confidentialOnly,
    });
    return NextResponse.json(created, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'Unable to create workspace.' }, { status: 500 });
  }
}
