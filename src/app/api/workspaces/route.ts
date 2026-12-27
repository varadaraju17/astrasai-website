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
import { isFirebaseAdminConfigured } from '@/lib/firebase/admin';
import { getSystemSettings, isFeatureEnabled } from '@/lib/system/settings';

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

  if (isFirebaseAdminConfigured()) {
    try {
      const settings = await getSystemSettings();
      if (!isFeatureEnabled(settings, 'workspace_os') && auth.user.role !== 'admin') {
        return NextResponse.json(
          { error: 'Enterprise Workspace OS is currently disabled behind a feature flag.' },
          { status: 503 }
        );
      }
    } catch {
      return NextResponse.json({ error: 'Platform settings unavailable.' }, { status: 503 });
    }
  }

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
