import { NextResponse } from 'next/server';
import { requireActiveUser } from '@/lib/auth/authorize';
import { hasWorkspacePermission } from '@/lib/workspace/rbac';
import { getWorkspaceForMember, listWorkspaceMembers } from '@/lib/workspace/store';

/**
 * Workspace-scoped metrics endpoint (F-04 delta): allows authorized workspace members
 * to inspect their own tenant's capacity & privacy posture without exposing global
 * provider quotas, Redis/QStash config, or cross-tenant telemetry.
 */
export async function GET(req: Request, context: { params: Promise<{ workspaceId: string }> }) {
  const auth = await requireActiveUser(req);
  if ('response' in auth) return auth.response;
  const { workspaceId } = await context.params;
  if (!workspaceId || workspaceId.length > 80) {
    return NextResponse.json({ error: 'Invalid workspace ID.' }, { status: 400 });
  }

  try {
    const summary = await getWorkspaceForMember(
      workspaceId,
      auth.user.uid,
      auth.user.role === 'admin'
    );
    if (!summary) {
      return NextResponse.json({ error: 'Workspace not found.' }, { status: 404 });
    }
    if (!hasWorkspacePermission(summary.role, 'members:read')) {
      return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });
    }
    const members = await listWorkspaceMembers(workspaceId);
    return NextResponse.json(
      {
        workspaceId: summary.workspace.id,
        role: summary.role,
        memberCount: members.length,
        maxMembers: summary.workspace.quota.maxMembers,
        confidentialOnly: summary.workspace.quota.confidentialOnly,
        updatedAt: summary.workspace.updatedAt,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch {
    return NextResponse.json({ error: 'Unable to load workspace metrics.' }, { status: 500 });
  }
}
