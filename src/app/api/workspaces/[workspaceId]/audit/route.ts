import { NextResponse } from 'next/server';
import { requireActiveUser } from '@/lib/auth/authorize';
import { hasWorkspacePermission } from '@/lib/workspace/rbac';
import { getWorkspaceForMember, listWorkspaceAuditEntries } from '@/lib/workspace/store';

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
    if (!hasWorkspacePermission(summary.role, 'audit:read')) {
      return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });
    }
    const audit = await listWorkspaceAuditEntries(workspaceId);
    return NextResponse.json(audit, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'Unable to load audit log.' }, { status: 500 });
  }
}
