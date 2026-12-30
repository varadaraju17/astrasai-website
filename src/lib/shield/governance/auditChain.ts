import crypto from 'node:crypto';
import type { Firestore } from 'firebase-admin/firestore';
import { createShield } from '../index';
import { SHIELD_GOVERNANCE_COLLECTIONS, type PrivacyAuditEntry } from './types';

export const PRIVACY_AUDIT_GENESIS_HASH = '0'.repeat(64);
const auditRedactor = createShield({ profile: 'india-strict' });

export interface PrivacyAuditHashInput {
  seq: number;
  workspaceId: string;
  actorUid: string;
  action: string;
  target: string;
  details: string;
  prevHash: string;
  createdAt: string;
}

/**
 * Deterministic SHA-256 chain hash matching workspace_audit_logs conventions.
 */
export function computePrivacyAuditHash(entry: PrivacyAuditHashInput): string {
  const canonical = JSON.stringify([
    entry.seq,
    entry.workspaceId,
    entry.actorUid,
    entry.action,
    entry.target,
    entry.details,
    entry.prevHash,
    entry.createdAt,
  ]);
  return crypto.createHash('sha256').update(canonical, 'utf8').digest('hex');
}

/**
 * Scrubs any accidental PII from audit metadata before persisting or hashing.
 */
export function redactAuditDetails(raw: string): string {
  const clipped = raw.slice(0, 300);
  const res = auditRedactor.redact({ text: clipped, blockHighRiskSecrets: false, mode: 'typed' });
  return (res.protectedText ?? clipped).slice(0, 300);
}

/**
 * Verifies an ordered (ascending seq) sequence of privacy audit entries.
 */
export function verifyPrivacyAuditChain(entries: readonly PrivacyAuditEntry[]): {
  valid: boolean;
  checked: number;
  brokenAtSeq?: number;
  reason?: string;
} {
  let expectedPrev = PRIVACY_AUDIT_GENESIS_HASH;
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
    if (entry.hash !== computePrivacyAuditHash(entry)) {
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
 * Appends a redacted, SHA-256 hash-chained privacy audit entry transactionally.
 */
export async function appendPrivacyAuditEvent(
  db: Firestore,
  params: {
    workspaceId: string;
    actorUid: string;
    action: string;
    target: string;
    details: string;
  }
): Promise<PrivacyAuditEntry> {
  const col = db.collection(SHIELD_GOVERNANCE_COLLECTIONS.auditEvents);
  const headRef = col.doc(
    `__head_${params.workspaceId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64)}`
  );

  return db.runTransaction(async (tx) => {
    const headSnap = await tx.get(headRef);
    const headData = headSnap.exists ? headSnap.data() : undefined;
    const lastSeq = typeof headData?.lastSeq === 'number' ? headData.lastSeq : 0;
    const prevHash =
      typeof headData?.lastHash === 'string' && headData.lastHash.length === 64
        ? headData.lastHash
        : PRIVACY_AUDIT_GENESIS_HASH;
    const seq = lastSeq + 1;
    const createdAt = new Date().toISOString();

    const input: PrivacyAuditHashInput = {
      seq,
      workspaceId: params.workspaceId.slice(0, 80),
      actorUid: params.actorUid.slice(0, 80),
      action: params.action.slice(0, 80),
      target: params.target.slice(0, 160),
      details: redactAuditDetails(params.details),
      prevHash,
      createdAt,
    };
    const hash = computePrivacyAuditHash(input);
    const id = `pa_${params.workspaceId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 32)}_${String(seq).padStart(6, '0')}`;
    const entry: PrivacyAuditEntry = { id, ...input, hash };
    tx.set(col.doc(id), entry);
    tx.set(headRef, {
      workspaceId: params.workspaceId,
      lastSeq: seq,
      lastHash: hash,
      updatedAt: createdAt,
    });
    return entry;
  });
}

export async function listPrivacyAuditEvents(
  db: Firestore,
  workspaceId: string,
  limit = 100
): Promise<{
  entries: PrivacyAuditEntry[];
  integrity: ReturnType<typeof verifyPrivacyAuditChain> & { partial?: boolean; totalSeq?: number };
}> {
  const safeLimit = Math.min(Math.max(limit, 1), 200);
  const safeWs = workspaceId.replace(/[^a-zA-Z0-9_-]/g, '_');
  const col = db.collection(SHIELD_GOVERNANCE_COLLECTIONS.auditEvents);
  const headSnap = await col.doc(`__head_${safeWs.slice(0, 64)}`).get();
  const lastSeq =
    headSnap.exists && typeof headSnap.data()?.lastSeq === 'number'
      ? (headSnap.data()!.lastSeq as number)
      : 0;

  if (lastSeq > 0 && typeof db.getAll === 'function') {
    const count = Math.min(lastSeq, safeLimit);
    const refs = Array.from({ length: count }, (_, idx) =>
      col.doc(`pa_${safeWs.slice(0, 32)}_${String(idx + 1).padStart(6, '0')}`)
    );
    const snaps = await db.getAll(...refs);
    const entries = snaps
      .filter((s) => s.exists)
      .map((s) => ({ id: s.id, ...(s.data() as Omit<PrivacyAuditEntry, 'id'>) }));
    const integrity = verifyPrivacyAuditChain(entries);
    return {
      entries,
      integrity: {
        ...integrity,
        ...(lastSeq > safeLimit ? { partial: true, totalSeq: lastSeq } : {}),
      },
    };
  }

  const snap = await col.where('workspaceId', '==', workspaceId).limit(safeLimit).get();
  const entries = snap.docs
    .filter((d) => !d.id.startsWith('__head_'))
    .map((d) => ({ id: d.id, ...(d.data() as Omit<PrivacyAuditEntry, 'id'>) }))
    .sort((a, b) => a.seq - b.seq);
  const integrity = verifyPrivacyAuditChain(entries);
  return {
    entries,
    integrity: {
      ...integrity,
      ...(lastSeq > entries.length ? { partial: true, totalSeq: lastSeq } : {}),
    },
  };
}
