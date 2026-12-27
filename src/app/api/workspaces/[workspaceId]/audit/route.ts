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
    const url = new URL(req.url);
    const afterSeqParam = url.searchParams.get('afterSeq');
    const limitParam = url.searchParams.get('limit');
    const afterSeq =
      afterSeqParam && /^\d+$/.test(afterSeqParam) ? Number(afterSeqParam) : undefined;
    const limit = limitParam && /^\d+$/.test(limitParam) ? Number(limitParam) : 100;
    const audit = await listWorkspaceAuditEntries(workspaceId, { afterSeq, limit });
    return NextResponse.json(audit, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'Unable to load audit log.' }, { status: 500 });
  }
}
