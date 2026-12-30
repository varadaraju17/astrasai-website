import { NextResponse } from 'next/server';
import { requireActiveUser } from '@/lib/auth/authorize';
import { hasWorkspacePermission } from '@/lib/workspace/rbac';
import { getWorkspaceForMember } from '@/lib/workspace/store';
import { ShieldGovernanceError } from './consentStore';

export interface ShieldAccessContext {
  uid: string;
  email: string;
  isGlobalAdmin: boolean;
  workspaceId: string;
  isWorkspaceAdmin: boolean;
}

export async function resolveShieldAccess(
  req: Request,
  rawWorkspaceId: string | null | undefined,
  options: { requireAdmin?: boolean } = {}
): Promise<{ ctx: ShieldAccessContext } | { response: NextResponse }> {
  const auth = await requireActiveUser(req);
  if ('response' in auth && auth.response) return { response: auth.response };
  if (!('user' in auth) || !auth.user) {
    return {
      response: NextResponse.json(
        { error: 'Unauthorized.' },
        { status: 401, headers: { 'Cache-Control': 'no-store' } }
      ),
    };
  }

  const isGlobalAdmin = auth.user.role === 'admin';
  const requested = (rawWorkspaceId ?? '').trim();
  const workspaceId = requested.length > 0 ? requested.slice(0, 80) : 'personal';

  if (workspaceId === 'personal') {
    if (options.requireAdmin && !isGlobalAdmin) {
      return {
        response: NextResponse.json(
          { error: 'Administrator privileges required for global governance actions.' },
          { status: 403, headers: { 'Cache-Control': 'no-store' } }
        ),
      };
    }
    return {
      ctx: {
        uid: auth.user.uid,
        email: auth.user.email,
        isGlobalAdmin,
        workspaceId: 'personal',
        isWorkspaceAdmin: isGlobalAdmin,
      },
    };
  }

  const summary = await getWorkspaceForMember(workspaceId, auth.user.uid, isGlobalAdmin);
  if (!summary) {
    return {
      response: NextResponse.json(
        { error: 'Workspace not found.' },
        { status: 404, headers: { 'Cache-Control': 'no-store' } }
      ),
    };
  }
  const isWorkspaceAdmin = isGlobalAdmin || hasWorkspacePermission(summary.role, 'audit:read');
  if (options.requireAdmin && !isWorkspaceAdmin) {
    return {
      response: NextResponse.json(
        { error: 'Workspace admin privileges required.' },
        { status: 403, headers: { 'Cache-Control': 'no-store' } }
      ),
    };
  }

  return {
    ctx: {
      uid: auth.user.uid,
      email: auth.user.email,
      isGlobalAdmin,
      workspaceId,
      isWorkspaceAdmin,
    },
  };
}

export const MAX_SHIELD_BODY_BYTES = 16_384;

/**
 * Reads and bounds JSON request bodies before parsing to guard against oversized payloads.
 */
export async function readBoundedJson(
  req: Request,
  maxBytes = MAX_SHIELD_BODY_BYTES
): Promise<{ data: unknown } | { response: NextResponse }> {
  const lenHeader = req.headers.get('content-length');
  if (lenHeader && Number.isFinite(Number(lenHeader)) && Number(lenHeader) > maxBytes) {
    return {
      response: NextResponse.json(
        { error: 'Payload too large.' },
        { status: 413, headers: { 'Cache-Control': 'no-store' } }
      ),
    };
  }
  try {
    const raw = await req.text();
    if (Buffer.byteLength(raw, 'utf8') > maxBytes) {
      return {
        response: NextResponse.json(
          { error: 'Payload too large.' },
          { status: 413, headers: { 'Cache-Control': 'no-store' } }
        ),
      };
    }
    return { data: JSON.parse(raw) };
  } catch {
    return {
      response: NextResponse.json(
        { error: 'Invalid JSON body.' },
        { status: 400, headers: { 'Cache-Control': 'no-store' } }
      ),
    };
  }
}

export function shieldErrorResponse(error: unknown, fallbackMessage: string): NextResponse {
  if (error instanceof ShieldGovernanceError) {
    return NextResponse.json(
      { error: error.message, code: error.code },
      { status: error.status, headers: { 'Cache-Control': 'no-store' } }
    );
  }
  return NextResponse.json(
    { error: fallbackMessage },
    { status: 500, headers: { 'Cache-Control': 'no-store' } }
  );
}
