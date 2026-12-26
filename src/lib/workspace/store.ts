import { getAdminDb } from '@/lib/firebase/admin';
import {
  AUDIT_GENESIS_HASH,
  appendWorkspaceAuditLog,
  verifyAuditChain,
} from '@/lib/workspace/auditLog';
import {
  DEFAULT_FREE_WORKSPACE_QUOTA,
  type OrgRecord,
  type WorkspaceAuditEntry,
  type WorkspaceMemberRecord,
  type WorkspaceRecord,
  type WorkspaceRole,
} from '@/lib/workspace/types';

export interface WorkspaceSummary {
  workspace: WorkspaceRecord;
  org: OrgRecord | null;
  role: WorkspaceRole;
}

function slugify(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return base || 'workspace';
}

function memberDocId(workspaceId: string, userId: string): string {
  return `${workspaceId}__${userId}`;
}

export async function listUserWorkspaces(userId: string): Promise<WorkspaceSummary[]> {
  const db = getAdminDb();
  if (!db) return [];

  const memberSnap = await db
    .collection('workspace_members')
    .where('userId', '==', userId)
    .orderBy('createdAt', 'desc')
    .limit(50)
    .get();

  if (memberSnap.empty) return [];

  const results: WorkspaceSummary[] = [];
  for (const doc of memberSnap.docs) {
    const m = doc.data() as WorkspaceMemberRecord;
    const wsDoc = await db.collection('workspaces').doc(m.workspaceId).get();
    if (!wsDoc.exists) continue;
    const workspace = wsDoc.data() as WorkspaceRecord;
    const orgDoc = await db.collection('orgs').doc(workspace.orgId).get();
    const org = orgDoc.exists ? (orgDoc.data() as OrgRecord) : null;
    results.push({ workspace, org, role: m.role });
  }
  return results;
}

export async function createWorkspaceWithOrg(params: {
  ownerUid: string;
  ownerEmail: string;
  orgName?: string;
  name: string;
  description?: string;
  confidentialOnly?: boolean;
}): Promise<WorkspaceSummary> {
  const db = getAdminDb();
  if (!db) throw new Error('Database unavailable.');

  const now = new Date().toISOString();
  const orgRef = db.collection('orgs').doc();
  const wsRef = db.collection('workspaces').doc();
  const memberRef = db.collection('workspace_members').doc(memberDocId(wsRef.id, params.ownerUid));

  const org: OrgRecord = {
    id: orgRef.id,
    name: params.orgName?.trim() || `${params.name} Org`,
    ownerUid: params.ownerUid,
    plan: 'free',
    createdAt: now,
    updatedAt: now,
  };

  const workspace: WorkspaceRecord = {
    id: wsRef.id,
    orgId: orgRef.id,
    name: params.name,
    slug: slugify(params.name),
    ownerUid: params.ownerUid,
    description: params.description ?? '',
    quota: {
      ...DEFAULT_FREE_WORKSPACE_QUOTA,
      confidentialOnly: Boolean(params.confidentialOnly),
    },
    createdAt: now,
    updatedAt: now,
  };

  const member: WorkspaceMemberRecord = {
    id: memberRef.id,
    orgId: orgRef.id,
    workspaceId: wsRef.id,
    userId: params.ownerUid,
    email: params.ownerEmail,
    role: 'owner',
    addedBy: params.ownerUid,
    createdAt: now,
  };

  const batch = db.batch();
  batch.set(orgRef, org);
  batch.set(wsRef, { ...workspace, auditSeq: 0, auditLastHash: AUDIT_GENESIS_HASH });
  batch.set(memberRef, member);
  await batch.commit();

  await appendWorkspaceAuditLog({
    orgId: org.id,
    workspaceId: workspace.id,
    actorUid: params.ownerUid,
    actorEmail: params.ownerEmail,
    action: 'workspace.created',
    target: workspace.id,
    details: `Created workspace "${workspace.name}"`,
  });

  return { workspace, org, role: 'owner' };
}

export async function getWorkspaceForMember(
  workspaceId: string,
  userId: string,
  isPlatformAdmin = false
): Promise<WorkspaceSummary | null> {
  const db = getAdminDb();
  if (!db) return null;

  const wsDoc = await db.collection('workspaces').doc(workspaceId).get();
  if (!wsDoc.exists) return null;
  const workspace = wsDoc.data() as WorkspaceRecord;

  const memberDoc = await db
    .collection('workspace_members')
    .doc(memberDocId(workspaceId, userId))
    .get();
  if (!memberDoc.exists && !isPlatformAdmin) return null;

  const role: WorkspaceRole = memberDoc.exists
    ? ((memberDoc.data() as WorkspaceMemberRecord).role ?? 'viewer')
    : 'admin';
  const orgDoc = await db.collection('orgs').doc(workspace.orgId).get();
  const org = orgDoc.exists ? (orgDoc.data() as OrgRecord) : null;
  return { workspace, org, role };
}

export async function updateWorkspaceSettings(params: {
  workspace: WorkspaceRecord;
  actorUid: string;
  actorEmail: string;
  patch: { name?: string; description?: string; confidentialOnly?: boolean };
}): Promise<WorkspaceRecord> {
  const db = getAdminDb();
  if (!db) throw new Error('Database unavailable.');

  const updatedAt = new Date().toISOString();
  const next: WorkspaceRecord = {
    ...params.workspace,
    ...(params.patch.name !== undefined
      ? { name: params.patch.name, slug: slugify(params.patch.name) }
      : {}),
    ...(params.patch.description !== undefined ? { description: params.patch.description } : {}),
    quota: {
      ...params.workspace.quota,
      ...(params.patch.confidentialOnly !== undefined
        ? { confidentialOnly: params.patch.confidentialOnly }
        : {}),
    },
    updatedAt,
  };

  await db.collection('workspaces').doc(params.workspace.id).update({
    name: next.name,
    slug: next.slug,
    description: next.description,
    quota: next.quota,
    updatedAt,
  });

  await appendWorkspaceAuditLog({
    orgId: next.orgId,
    workspaceId: next.id,
    actorUid: params.actorUid,
    actorEmail: params.actorEmail,
    action: 'workspace.updated',
    target: next.id,
    details: `Updated fields: ${Object.keys(params.patch).join(', ') || 'none'}`,
  });

  return next;
}

export async function listWorkspaceMembers(workspaceId: string): Promise<WorkspaceMemberRecord[]> {
  const db = getAdminDb();
  if (!db) return [];

  const snap = await db
    .collection('workspace_members')
    .where('workspaceId', '==', workspaceId)
    .limit(50)
    .get();
  return snap.docs.map((d) => d.data() as WorkspaceMemberRecord);
}

export async function upsertWorkspaceMember(params: {
  workspace: WorkspaceRecord;
  actorUid: string;
  actorEmail: string;
  userId: string;
  email: string;
  role: Exclude<WorkspaceRole, 'owner'>;
}): Promise<WorkspaceMemberRecord> {
  const db = getAdminDb();
  if (!db) throw new Error('Database unavailable.');

  const id = memberDocId(params.workspace.id, params.userId);
  const ref = db.collection('workspace_members').doc(id);
  const existing = await ref.get();
  if (existing.exists && (existing.data() as WorkspaceMemberRecord).role === 'owner') {
    throw new Error('Cannot overwrite workspace owner role.');
  }
  const now = new Date().toISOString();
  const record: WorkspaceMemberRecord = {
    id,
    orgId: params.workspace.orgId,
    workspaceId: params.workspace.id,
    userId: params.userId,
    email: params.email,
    role: params.role,
    addedBy: params.actorUid,
    createdAt: existing.exists
      ? ((existing.data() as WorkspaceMemberRecord).createdAt ?? now)
      : now,
  };
  await ref.set(record);

  await appendWorkspaceAuditLog({
    orgId: params.workspace.orgId,
    workspaceId: params.workspace.id,
    actorUid: params.actorUid,
    actorEmail: params.actorEmail,
    action: existing.exists ? 'member.role_updated' : 'member.added',
    target: params.userId,
    details: `${params.email} -> ${params.role}`,
  });

  return record;
}

export async function removeWorkspaceMember(params: {
  workspace: WorkspaceRecord;
  actorUid: string;
  actorEmail: string;
  targetUserId: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const db = getAdminDb();
  if (!db) throw new Error('Database unavailable.');

  const ref = db
    .collection('workspace_members')
    .doc(memberDocId(params.workspace.id, params.targetUserId));
  const snap = await ref.get();
  if (!snap.exists) return { ok: false, error: 'Member not found.' };
  const target = snap.data() as WorkspaceMemberRecord;
  if (target.role === 'owner') {
    return { ok: false, error: 'Workspace owner cannot be removed.' };
  }

  await ref.delete();
  await appendWorkspaceAuditLog({
    orgId: params.workspace.orgId,
    workspaceId: params.workspace.id,
    actorUid: params.actorUid,
    actorEmail: params.actorEmail,
    action: 'member.removed',
    target: params.targetUserId,
    details: `Removed ${target.email}`,
  });
  return { ok: true };
}

export async function listWorkspaceAuditEntries(workspaceId: string): Promise<{
  entries: WorkspaceAuditEntry[];
  integrity: ReturnType<typeof verifyAuditChain>;
}> {
  const db = getAdminDb();
  if (!db) return { entries: [], integrity: { valid: true, checked: 0 } };

  const snap = await db
    .collection('workspace_audit_logs')
    .where('workspaceId', '==', workspaceId)
    .orderBy('seq', 'asc')
    .limit(200)
    .get();
  const entries = snap.docs.map((d) => d.data() as WorkspaceAuditEntry);
  return { entries, integrity: verifyAuditChain(entries) };
}
