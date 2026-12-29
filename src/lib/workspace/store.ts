import { accountDeletionRef } from '@/lib/account/deletionMarker';
import { getAdminDb } from '@/lib/firebase/admin';
import {
  AUDIT_GENESIS_HASH,
  appendAuditInTransaction,
  computeAuditEntryHash,
  verifyAuditChain,
} from '@/lib/workspace/auditLog';
import {
  canAssignWorkspaceRole,
  canRemoveWorkspaceMember,
  hasWorkspacePermission,
} from '@/lib/workspace/rbac';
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

const WORKSPACE_ROLE_RANK: Record<WorkspaceRole, number> = {
  viewer: 1,
  editor: 2,
  admin: 3,
  owner: 4,
};

export function memberDocId(workspaceId: string, userId: string): string {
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

  const auditRef = db.collection('workspace_audit_logs').doc();
  const auditInput = {
    seq: 1,
    orgId: org.id,
    workspaceId: workspace.id,
    actorUid: params.ownerUid,
    actorEmail: params.ownerEmail.slice(0, 160),
    action: 'workspace.created',
    target: workspace.id.slice(0, 160),
    details: `Created workspace "${workspace.name}"`.slice(0, 300),
    prevHash: AUDIT_GENESIS_HASH,
    createdAt: now,
  };
  const initialAudit: WorkspaceAuditEntry = {
    id: auditRef.id,
    ...auditInput,
    hash: computeAuditEntryHash(auditInput),
  };

  await db.runTransaction(async (tx) => {
    const deletion = await tx.get(accountDeletionRef(db, params.ownerUid));
    if (deletion.exists) throw new Error('Account deletion in progress.');
    tx.set(orgRef, org);
    tx.set(wsRef, { ...workspace, auditSeq: 1, auditLastHash: initialAudit.hash });
    tx.set(memberRef, member);
    tx.set(auditRef, initialAudit);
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

  const wsRef = db.collection('workspaces').doc(params.workspace.id);
  const updatedAt = new Date().toISOString();

  return db.runTransaction(async (tx) => {
    const wsSnap = await tx.get(wsRef);
    if (!wsSnap.exists) throw new Error('Workspace not found.');
    const current = wsSnap.data() as WorkspaceRecord;
    const next: WorkspaceRecord = {
      ...current,
      ...(params.patch.name !== undefined
        ? { name: params.patch.name, slug: slugify(params.patch.name) }
        : {}),
      ...(params.patch.description !== undefined ? { description: params.patch.description } : {}),
      quota: {
        ...current.quota,
        ...(params.patch.confidentialOnly !== undefined
          ? { confidentialOnly: params.patch.confidentialOnly }
          : {}),
      },
      updatedAt,
    };

    tx.update(wsRef, {
      name: next.name,
      slug: next.slug,
      description: next.description,
      quota: next.quota,
      updatedAt,
    });

    appendAuditInTransaction(db, tx, wsRef, wsSnap.data(), {
      orgId: next.orgId,
      workspaceId: next.id,
      actorUid: params.actorUid,
      actorEmail: params.actorEmail,
      action: 'workspace.updated',
      target: next.id,
      details: `Updated fields: ${Object.keys(params.patch).join(', ') || 'none'}`,
    });

    return next;
  });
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
  isPlatformAdmin?: boolean;
}): Promise<
  | { ok: true; member: WorkspaceMemberRecord; created: boolean }
  | { ok: false; status: number; error: string }
> {
  const db = getAdminDb();
  if (!db) throw new Error('Database unavailable.');

  const isPlatformAdmin = Boolean(params.isPlatformAdmin);
  const wsRef = db.collection('workspaces').doc(params.workspace.id);
  const actorMemberRef = db
    .collection('workspace_members')
    .doc(memberDocId(params.workspace.id, params.actorUid));
  const id = memberDocId(params.workspace.id, params.userId);
  const memberRef = db.collection('workspace_members').doc(id);
  const membersQuery = db
    .collection('workspace_members')
    .where('workspaceId', '==', params.workspace.id);

  return db.runTransaction(async (tx) => {
    const [wsSnap, actorSnap, existing, countSnap] = await Promise.all([
      tx.get(wsRef),
      tx.get(actorMemberRef),
      tx.get(memberRef),
      tx.get(membersQuery.count()),
    ]);
    if (!wsSnap.exists) {
      return { ok: false as const, status: 404, error: 'Workspace not found.' };
    }
    if (!actorSnap.exists && !isPlatformAdmin) {
      return { ok: false as const, status: 403, error: 'Forbidden.' };
    }
    const actorRole: WorkspaceRole = actorSnap.exists
      ? ((actorSnap.data() as WorkspaceMemberRecord).role ?? 'viewer')
      : 'admin';
    if (!isPlatformAdmin && !canAssignWorkspaceRole(actorRole, params.role)) {
      return { ok: false as const, status: 403, error: 'Insufficient role to assign member.' };
    }
    const wsData = wsSnap.data() as WorkspaceRecord;
    if (existing.exists) {
      const existingRole = (existing.data() as WorkspaceMemberRecord).role;
      if (existingRole === 'owner') {
        return { ok: false as const, status: 403, error: 'Cannot overwrite workspace owner role.' };
      }
      if (!isPlatformAdmin && WORKSPACE_ROLE_RANK[existingRole] >= WORKSPACE_ROLE_RANK[actorRole]) {
        return {
          ok: false as const,
          status: 403,
          error: 'Insufficient rank to modify a peer or higher-role member.',
        };
      }
    }
    const currentCount = countSnap.data().count;
    if (!existing.exists && currentCount >= wsData.quota.maxMembers) {
      return {
        ok: false as const,
        status: 403,
        error: 'Workspace member limit reached for current plan.',
      };
    }

    const now = new Date().toISOString();
    const record: WorkspaceMemberRecord = {
      id,
      orgId: wsData.orgId,
      workspaceId: params.workspace.id,
      userId: params.userId,
      email: params.email,
      role: params.role,
      addedBy: params.actorUid,
      createdAt: existing.exists
        ? ((existing.data() as WorkspaceMemberRecord).createdAt ?? now)
        : now,
    };
    tx.set(memberRef, record);
    appendAuditInTransaction(db, tx, wsRef, wsSnap.data(), {
      orgId: wsData.orgId,
      workspaceId: params.workspace.id,
      actorUid: params.actorUid,
      actorEmail: params.actorEmail,
      action: existing.exists ? 'member.role_updated' : 'member.added',
      target: params.userId,
      details: `${params.email} -> ${params.role}`,
    });
    return { ok: true as const, member: record, created: !existing.exists };
  });
}

export async function removeWorkspaceMember(params: {
  workspace: WorkspaceRecord;
  actorUid: string;
  actorEmail: string;
  actorRole: WorkspaceRole;
  targetUserId: string;
  isPlatformAdmin?: boolean;
}): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const db = getAdminDb();
  if (!db) throw new Error('Database unavailable.');

  const isPlatformAdmin = Boolean(params.isPlatformAdmin);
  const wsRef = db.collection('workspaces').doc(params.workspace.id);
  const actorMemberRef = db
    .collection('workspace_members')
    .doc(memberDocId(params.workspace.id, params.actorUid));
  const memberRef = db
    .collection('workspace_members')
    .doc(memberDocId(params.workspace.id, params.targetUserId));

  return db.runTransaction(async (tx) => {
    const [wsSnap, actorSnap, snap] = await Promise.all([
      tx.get(wsRef),
      tx.get(actorMemberRef),
      tx.get(memberRef),
    ]);
    if (!wsSnap.exists) return { ok: false as const, status: 404, error: 'Workspace not found.' };
    if (!actorSnap.exists && !isPlatformAdmin) {
      return { ok: false as const, status: 403, error: 'Forbidden.' };
    }
    const effectiveActorRole: WorkspaceRole = actorSnap.exists
      ? ((actorSnap.data() as WorkspaceMemberRecord).role ?? 'viewer')
      : 'admin';
    if (!isPlatformAdmin && !hasWorkspacePermission(effectiveActorRole, 'members:manage')) {
      return { ok: false as const, status: 403, error: 'Forbidden.' };
    }
    if (!snap.exists) return { ok: false as const, status: 400, error: 'Member not found.' };
    const target = snap.data() as WorkspaceMemberRecord;
    if (target.role === 'owner') {
      return { ok: false as const, status: 400, error: 'Workspace owner cannot be removed.' };
    }
    if (!isPlatformAdmin && !canRemoveWorkspaceMember(effectiveActorRole, target.role)) {
      return {
        ok: false as const,
        status: 403,
        error: 'Insufficient rank to remove a peer or higher-role member.',
      };
    }
    const wsData = wsSnap.data() as WorkspaceRecord;
    tx.delete(memberRef);
    appendAuditInTransaction(db, tx, wsRef, wsSnap.data(), {
      orgId: wsData.orgId,
      workspaceId: params.workspace.id,
      actorUid: params.actorUid,
      actorEmail: params.actorEmail,
      action: 'member.removed',
      target: params.targetUserId,
      details: `Removed ${target.email}`,
    });
    return { ok: true as const };
  });
}

export async function listWorkspaceAuditEntries(
  workspaceId: string,
  options?: { afterSeq?: number; limit?: number }
): Promise<{
  entries: WorkspaceAuditEntry[];
  nextAfterSeq: number | null;
  integrity: ReturnType<typeof verifyAuditChain>;
}> {
  const db = getAdminDb();
  if (!db) return { entries: [], nextAfterSeq: null, integrity: { valid: true, checked: 0 } };

  const pageSize = Math.min(200, Math.max(1, Math.floor(options?.limit ?? 100)));
  let query = db
    .collection('workspace_audit_logs')
    .where('workspaceId', '==', workspaceId)
    .orderBy('seq', 'asc');
  if (typeof options?.afterSeq === 'number' && options.afterSeq > 0) {
    query = query.startAfter(options.afterSeq);
  }
  const snap = await query.limit(pageSize + 1).get();
  const hasMore = snap.docs.length > pageSize;
  const pageDocs = hasMore ? snap.docs.slice(0, pageSize) : snap.docs;
  const entries = pageDocs.map((d) => d.data() as WorkspaceAuditEntry);
  const nextAfterSeq = hasMore && entries.length > 0 ? entries[entries.length - 1].seq : null;

  // Verify full chain from seq 1; for paged slices recompute SHA-256 hashes and check continuity.
  let integrity = verifyAuditChain(entries);
  if (typeof options?.afterSeq === 'number' && options.afterSeq > 0) {
    let valid = true;
    let brokenAtSeq: number | undefined;
    let reason: string | undefined;
    for (let i = 0; i < entries.length; i++) {
      if (i > 0) {
        if (entries[i].seq !== entries[i - 1].seq + 1) {
          valid = false;
          brokenAtSeq = entries[i].seq;
          reason = `Sequence gap inside page: expected ${entries[i - 1].seq + 1}, found ${entries[i].seq}`;
          break;
        }
        if (entries[i].prevHash !== entries[i - 1].hash) {
          valid = false;
          brokenAtSeq = entries[i].seq;
          reason = 'prevHash mismatch inside page';
          break;
        }
      }
      if (entries[i].hash !== computeAuditEntryHash(entries[i])) {
        valid = false;
        brokenAtSeq = entries[i].seq;
        reason = 'entry hash mismatch';
        break;
      }
    }
    integrity = { valid, checked: entries.length, ...(brokenAtSeq ? { brokenAtSeq, reason } : {}) };
  }

  const referencedUserIds = [
    ...new Set(
      entries
        .flatMap((entry) => [
          entry.actorUid,
          ...(entry.action.startsWith('member.') ? [entry.target] : []),
        ])
        .filter(Boolean)
    ),
  ];
  const markerRefs = referencedUserIds.map((uid) => accountDeletionRef(db, uid));
  const markers = markerRefs.length ? await db.getAll(...markerRefs) : [];
  const deletedUsers = new Set(referencedUserIds.filter((_uid, index) => markers[index]?.exists));
  const visibleEntries = entries.map((entry) => {
    const actorDeleted = deletedUsers.has(entry.actorUid);
    const memberDeleted = entry.action.startsWith('member.') && deletedUsers.has(entry.target);
    return actorDeleted || memberDeleted
      ? { ...entry, actorEmail: actorDeleted ? '' : entry.actorEmail, details: '' }
      : entry;
  });
  return { entries: visibleEntries, nextAfterSeq, integrity };
}
