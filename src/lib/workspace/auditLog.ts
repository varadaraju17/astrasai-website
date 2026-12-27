import crypto from 'node:crypto';
import * as Sentry from '@sentry/nextjs';
import { getAdminDb } from '@/lib/firebase/admin';
import type { WorkspaceAuditEntry } from '@/lib/workspace/types';

export const AUDIT_GENESIS_HASH = '0'.repeat(64);

export interface AuditHashInput {
  seq: number;
  orgId: string;
  workspaceId: string;
  actorUid: string;
  actorEmail: string;
  action: string;
  target: string;
  details: string;
  prevHash: string;
  createdAt: string;
}

/**
 * Computes a deterministic SHA-256 chain hash over canonical audit fields.
 * Modifying, deleting, or reordering any earlier record invalidates the chain.
 */
export function computeAuditEntryHash(entry: AuditHashInput): string {
  const canonical = JSON.stringify([
    entry.seq,
    entry.orgId,
    entry.workspaceId,
    entry.actorUid,
    entry.actorEmail,
    entry.action,
    entry.target,
    entry.details,
    entry.prevHash,
    entry.createdAt,
  ]);
  return crypto.createHash('sha256').update(canonical, 'utf8').digest('hex');
}

/**
 * Verifies an ordered (ascending seq) sequence of audit records.
 * Returns the index of the first tampered/broken entry, if any.
 */
export function verifyAuditChain(entries: readonly WorkspaceAuditEntry[]): {
  valid: boolean;
  checked: number;
  brokenAtSeq?: number;
  reason?: string;
} {
  let expectedPrev = AUDIT_GENESIS_HASH;
  let expectedSeq = 1;

  for (const entry of entries) {
    if (entry.seq !== expectedSeq) {
      return {
        valid: false,
        checked: expectedSeq - 1,
        brokenAtSeq: entry.seq,
        reason: `Sequence gap: expected ${expectedSeq}, found ${entry.seq}`,
      };
    }
    if (entry.prevHash !== expectedPrev) {
      return {
        valid: false,
        checked: expectedSeq - 1,
        brokenAtSeq: entry.seq,
        reason: 'prevHash mismatch',
      };
    }
    const recomputed = computeAuditEntryHash(entry);
    if (entry.hash !== recomputed) {
      return {
        valid: false,
        checked: expectedSeq - 1,
        brokenAtSeq: entry.seq,
        reason: 'entry hash mismatch',
      };
    }
    expectedPrev = entry.hash;
    expectedSeq += 1;
  }
  return { valid: true, checked: entries.length };
}

/**
 * Writes a hash-chained audit entry inside an existing Firestore transaction
 * so mutations and their audit records commit or roll back atomically.
 */
export function appendAuditInTransaction(
  db: NonNullable<ReturnType<typeof getAdminDb>>,
  tx: FirebaseFirestore.Transaction,
  wsRef: FirebaseFirestore.DocumentReference,
  wsData: FirebaseFirestore.DocumentData | undefined,
  params: {
    orgId: string;
    workspaceId: string;
    actorUid: string;
    actorEmail: string;
    action: string;
    target: string;
    details: string;
  }
): WorkspaceAuditEntry {
  const lastSeq = typeof wsData?.auditSeq === 'number' ? wsData.auditSeq : 0;
  const prevHash =
    typeof wsData?.auditLastHash === 'string' && wsData.auditLastHash.length === 64
      ? wsData.auditLastHash
      : AUDIT_GENESIS_HASH;
  const seq = lastSeq + 1;
  const createdAt = new Date().toISOString();
  const input: AuditHashInput = {
    seq,
    orgId: params.orgId,
    workspaceId: params.workspaceId,
    actorUid: params.actorUid,
    actorEmail: params.actorEmail.slice(0, 160),
    action: params.action.slice(0, 80),
    target: params.target.slice(0, 160),
    details: params.details.slice(0, 300),
    prevHash,
    createdAt,
  };
  const hash = computeAuditEntryHash(input);
  const docRef = db.collection('workspace_audit_logs').doc();
  const record: WorkspaceAuditEntry = { id: docRef.id, ...input, hash };
  tx.set(docRef, record);
  tx.update(wsRef, { auditSeq: seq, auditLastHash: hash });
  return record;
}

/**
 * Appends a tamper-evident hash-chained record inside a Firestore transaction.
 */
export async function appendWorkspaceAuditLog(params: {
  orgId: string;
  workspaceId: string;
  actorUid: string;
  actorEmail: string;
  action: string;
  target: string;
  details: string;
}): Promise<WorkspaceAuditEntry | null> {
  const db = getAdminDb();
  if (!db) return null;

  const wsRef = db.collection('workspaces').doc(params.workspaceId);

  try {
    return await db.runTransaction(async (tx) => {
      const wsSnap = await tx.get(wsRef);
      return appendAuditInTransaction(
        db,
        tx,
        wsRef,
        wsSnap.exists ? wsSnap.data() : undefined,
        params
      );
    });
  } catch {
    Sentry.captureMessage('Failed to append workspace audit log.', 'warning');
    return null;
  }
}
