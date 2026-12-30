import crypto from 'node:crypto';
import type { Firestore, QueryDocumentSnapshot } from 'firebase-admin/firestore';
import { ShieldGovernanceError } from './consentStore';
import {
  SHIELD_GOVERNANCE_COLLECTIONS,
  type ErasureTargetName,
  type ErasureTargetOutcome,
  type ErasureTargetReceipt,
  type RightsRequestRecord,
  type RightsRequestStatus,
  type RightsRequestType,
} from './types';

export interface ErasureExecutionHooks {
  /** Optional hook to purge Redis/semantic cache entries for this subject/workspace. */
  invalidateCaches?: (workspaceId: string, subjectUid: string) => Promise<number | null>;
}

const DEFAULT_BATCH_LIMIT = 100;

async function deleteScopedDocs(
  db: Firestore,
  collectionName: string,
  filters: Array<[string, string]>,
  extraFilter?: (doc: QueryDocumentSnapshot) => boolean
): Promise<number> {
  let query: FirebaseFirestore.Query = db.collection(collectionName);
  for (const [field, value] of filters) {
    query = query.where(field, '==', value);
  }
  let deleted = 0;
  let cursor: QueryDocumentSnapshot | undefined;
  while (true) {
    const page = await (cursor ? query.startAfter(cursor) : query).limit(DEFAULT_BATCH_LIMIT).get();
    if (page.empty) break;
    const batch = db.batch();
    let batchDeletes = 0;
    for (const doc of page.docs) {
      if (extraFilter && !extraFilter(doc)) continue;
      batch.delete(doc.ref);
      batchDeletes += 1;
    }
    if (batchDeletes > 0) {
      await batch.commit();
      deleted += batchDeletes;
    }
    if (page.docs.length < DEFAULT_BATCH_LIMIT) break;
    if (batchDeletes < page.docs.length) cursor = page.docs[page.docs.length - 1];
  }
  return deleted;
}

function makeReceipt(
  target: ErasureTargetName,
  outcome: ErasureTargetOutcome,
  deletedCount: number,
  reason?: string
): ErasureTargetReceipt {
  return {
    target,
    outcome,
    deletedCount,
    ...(reason ? { reason: reason.slice(0, 200) } : {}),
    processedAt: new Date().toISOString(),
  };
}

/**
 * Creates a rights request atomically (idempotent by workspaceId + subjectUid + idempotencyKey).
 */
export async function createRightsRequest(
  db: Firestore,
  input: {
    workspaceId: string;
    subjectUid: string;
    type: RightsRequestType;
    reason: string;
    idempotencyKey?: string;
    legalHold?: boolean;
    legalHoldReason?: string;
  }
): Promise<RightsRequestRecord> {
  const key = (input.idempotencyKey?.trim() || `${input.type}-${crypto.randomUUID()}`).slice(0, 80);
  const deterministicDigest = crypto
    .createHash('sha256')
    .update(`${input.workspaceId}:${input.subjectUid}:${key}`, 'utf8')
    .digest('hex')
    .slice(0, 24);
  const id = `rr_${deterministicDigest}`;
  const ref = db.collection(SHIELD_GOVERNANCE_COLLECTIONS.rightsRequests).doc(id);

  const now = new Date().toISOString();
  const record: RightsRequestRecord = {
    id,
    workspaceId: input.workspaceId,
    subjectUid: input.subjectUid,
    type: input.type,
    status: 'submitted',
    reason: input.reason.trim().slice(0, 500),
    idempotencyKey: key,
    legalHold: Boolean(input.legalHold),
    ...(input.legalHold && input.legalHoldReason
      ? { legalHoldReason: input.legalHoldReason.trim().slice(0, 240) }
      : {}),
    receipts: [],
    createdAt: now,
    updatedAt: now,
  };

  return db.runTransaction(async (tx) => {
    const existingSnap = await tx.get(ref);
    if (existingSnap.exists) {
      return { id: existingSnap.id, ...(existingSnap.data() as Omit<RightsRequestRecord, 'id'>) };
    }
    tx.set(ref, record);
    return record;
  });
}

export async function listRightsRequests(
  db: Firestore,
  workspaceId: string,
  subjectUid?: string
): Promise<RightsRequestRecord[]> {
  let query: FirebaseFirestore.Query = db
    .collection(SHIELD_GOVERNANCE_COLLECTIONS.rightsRequests)
    .where('workspaceId', '==', workspaceId);
  if (subjectUid) {
    query = query.where('subjectUid', '==', subjectUid);
  }
  const snap = await query.limit(100).get();
  return snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<RightsRequestRecord, 'id'>) }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/**
 * Executes an idempotent, per-target DPDP Rule 8/14 erasure pass across workspace/personal
 * collections. Never claims blind deletion when a legal hold applies or a target is unavailable.
 */
export async function executeErasureRequest(
  db: Firestore,
  input: {
    requestId: string;
    workspaceId: string;
    actorUid: string;
    legalHold?: boolean;
    legalHoldReason?: string;
  },
  hooks: ErasureExecutionHooks = {}
): Promise<RightsRequestRecord> {
  const ref = db.collection(SHIELD_GOVERNANCE_COLLECTIONS.rightsRequests).doc(input.requestId);
  const snap = await ref.get();
  if (!snap.exists) {
    throw new ShieldGovernanceError('REQUEST_NOT_FOUND', 'Rights request not found.', 404);
  }
  const current = { id: snap.id, ...(snap.data() as Omit<RightsRequestRecord, 'id'>) };
  if (current.workspaceId !== input.workspaceId) {
    throw new ShieldGovernanceError(
      'FORBIDDEN',
      'Rights request belongs to another workspace.',
      403
    );
  }
  if (current.type !== 'erasure') {
    throw new ShieldGovernanceError(
      'INVALID_REQUEST_TYPE',
      'Only erasure requests can run automated deletion.',
      400
    );
  }
  if (current.status === 'completed') {
    return current;
  }

  const legalHold = input.legalHold ?? current.legalHold;
  const legalHoldReason =
    input.legalHoldReason ??
    current.legalHoldReason ??
    'Statutory or security audit retention hold active.';
  const now = new Date().toISOString();

  if (legalHold) {
    const receipts: ErasureTargetReceipt[] = (
      [
        'conversations',
        'conversation_messages',
        'agent_memories',
        'rag_knowledge',
        'saved_previews',
        'semantic_cache',
        'consents',
      ] as ErasureTargetName[]
    ).map((t) => makeReceipt(t, 'legal_hold_exception', 0, legalHoldReason));
    const updated: RightsRequestRecord = {
      ...current,
      legalHold: true,
      legalHoldReason,
      status: 'partially_completed',
      receipts,
      resolvedBy: input.actorUid,
      resolvedAt: now,
      updatedAt: now,
    };
    await ref.set(updated);
    return updated;
  }

  const isPersonal = current.workspaceId === 'personal';
  const receipts: ErasureTargetReceipt[] = [];
  const scopeMatch = (doc: QueryDocumentSnapshot) =>
    isPersonal ? !doc.get('workspaceId') : doc.get('workspaceId') === current.workspaceId;

  const runTarget = async (target: ErasureTargetName, fn: () => Promise<number>) => {
    try {
      const count = await fn();
      receipts.push(makeReceipt(target, 'completed', count));
    } catch {
      receipts.push(makeReceipt(target, 'failed', 0, 'Target deletion failed; retryable.'));
    }
  };

  await runTarget('conversation_messages', () =>
    deleteScopedDocs(db, 'conversation_messages', [['userId', current.subjectUid]], scopeMatch)
  );
  await runTarget('conversations', () =>
    deleteScopedDocs(db, 'conversations', [['userId', current.subjectUid]], scopeMatch)
  );
  await runTarget('agent_memories', () =>
    deleteScopedDocs(db, 'agent_memories', [['ownerUid', current.subjectUid]], scopeMatch)
  );
  await runTarget('rag_knowledge', () =>
    deleteScopedDocs(db, 'rag_chunks', [['userId', current.subjectUid]], (doc) =>
      isPersonal
        ? !doc.get('enterpriseWorkspaceId')
        : doc.get('enterpriseWorkspaceId') === current.workspaceId
    )
  );
  await runTarget('saved_previews', () =>
    isPersonal
      ? deleteScopedDocs(db, 'saved_previews', [['userId', current.subjectUid]])
      : Promise.resolve(0)
  );

  // Cache invalidation hook (honestly reports unavailable when not wired)
  if (hooks.invalidateCaches) {
    try {
      const count = await hooks.invalidateCaches(current.workspaceId, current.subjectUid);
      if (count === null) {
        receipts.push(
          makeReceipt('semantic_cache', 'unavailable', 0, 'Cache backend unavailable for purge.')
        );
      } else {
        receipts.push(makeReceipt('semantic_cache', 'completed', count));
      }
    } catch {
      receipts.push(makeReceipt('semantic_cache', 'failed', 0, 'Cache purge failed; retryable.'));
    }
  } else {
    receipts.push(
      makeReceipt(
        'semantic_cache',
        'pending',
        0,
        'TTL-scoped cache expiry active; immediate purge hook not configured.'
      )
    );
  }

  // Mark active consents withdrawn (preserve redacted event audit ledger)
  try {
    const snapConsents = await db
      .collection(SHIELD_GOVERNANCE_COLLECTIONS.consents)
      .where('workspaceId', '==', current.workspaceId)
      .where('subjectUid', '==', current.subjectUid)
      .where('granted', '==', true)
      .limit(50)
      .get();
    if (!snapConsents.empty) {
      const batch = db.batch();
      for (const doc of snapConsents.docs) {
        const rev = (typeof doc.get('revision') === 'number' ? doc.get('revision') : 0) + 1;
        batch.update(doc.ref, { granted: false, withdrawnAt: now, revision: rev, updatedAt: now });
      }
      await batch.commit();
    }
    receipts.push(makeReceipt('consents', 'completed', snapConsents.size));
  } catch {
    receipts.push(makeReceipt('consents', 'failed', 0, 'Consent withdrawal update failed.'));
  }

  const anyIncomplete = receipts.some((r) => r.outcome !== 'completed');
  const nextStatus: RightsRequestStatus = anyIncomplete ? 'partially_completed' : 'completed';
  const updated: RightsRequestRecord = {
    ...current,
    status: nextStatus,
    receipts,
    resolvedBy: input.actorUid,
    resolvedAt: now,
    updatedAt: now,
  };
  await ref.set(updated);
  return updated;
}
