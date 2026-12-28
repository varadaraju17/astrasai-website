import crypto from 'node:crypto';
import { FieldValue, type Query } from 'firebase-admin/firestore';
import { getAdminDb } from '@/lib/firebase/admin';
import { l2Normalize } from '@/lib/agent/rag/rrf';
import { EMBEDDING_DIM, EMBEDDING_MODEL_ID } from '@/lib/agent/rag/vectorStore';

export type RagAclTag = 'public' | 'sales' | 'hr' | 'internal' | 'quarantined';

export interface CloudWorkspaceRecord {
  id: string;
  userId: string;
  name: string;
  docCount: number;
  chunkCount: number;
  activeVersion?: string;
  updatedAt?: string;
}

export interface VectorSearchHit {
  id: number;
  label: string;
  heading: string;
  text: string;
  aclTag: RagAclTag;
  score: number;
}

export class WorkspaceNotFoundError extends Error {
  constructor(message = 'Workspace not found') {
    super(message);
    this.name = 'WorkspaceNotFoundError';
  }
}

export class WorkspaceLimitError extends Error {
  constructor(message = 'Workspace limit reached') {
    super(message);
    this.name = 'WorkspaceLimitError';
  }
}

const MAX_CHUNKS_PER_SYNC = 100;
const FIRESTORE_BATCH_SIZE = 400;

export function isValidEmbeddingVector(vec: unknown): vec is number[] {
  if (!Array.isArray(vec) || vec.length !== EMBEDDING_DIM) return false;
  let sumSq = 0;
  for (let i = 0; i < vec.length; i++) {
    const v = vec[i];
    if (typeof v !== 'number' || !Number.isFinite(v)) return false;
    sumSq += v * v;
  }
  return Number.isFinite(sumSq) && sumSq > 1e-12;
}

async function deleteQueryInBatches(baseQuery: Query): Promise<number> {
  const db = getAdminDb();
  if (!db) return 0;
  let deleted = 0;
  while (true) {
    const snap = await baseQuery.limit(FIRESTORE_BATCH_SIZE).get();
    if (snap.empty) break;
    const batch = db.batch();
    for (const doc of snap.docs) {
      batch.delete(doc.ref);
    }
    await batch.commit();
    deleted += snap.size;
    if (snap.size < FIRESTORE_BATCH_SIZE) break;
  }
  return deleted;
}

export async function listUserRagWorkspaces(
  userId: string,
  options: { limit?: number } = {}
): Promise<CloudWorkspaceRecord[]> {
  const db = getAdminDb();
  if (!db) return [];
  const cap = Math.min(100, Math.max(1, options.limit ?? 25));
  const snap = await db
    .collection('rag_workspaces')
    .where('userId', '==', userId)
    .orderBy('updatedAt', 'desc')
    .limit(cap)
    .get();

  return snap.docs.map((doc) => {
    const d = doc.data();
    return {
      id: doc.id,
      userId: String(d.userId || ''),
      name: String(d.name || 'Workspace'),
      docCount: Number(d.docCount || 0),
      chunkCount: Number(d.chunkCount || 0),
      activeVersion: typeof d.activeVersion === 'string' ? d.activeVersion : undefined,
      updatedAt:
        d.updatedAt && typeof d.updatedAt.toDate === 'function'
          ? d.updatedAt.toDate().toISOString()
          : undefined,
    };
  });
}

export async function countUserRagWorkspaces(userId: string): Promise<number> {
  const db = getAdminDb();
  if (!db) return 0;
  const snap = await db.collection('rag_workspaces').where('userId', '==', userId).select().get();
  return snap.size;
}

export async function upsertRagWorkspace(params: {
  userId: string;
  name: string;
  workspaceId?: string;
  isAdmin?: boolean;
  maxWorkspaces?: number;
}): Promise<CloudWorkspaceRecord> {
  const db = getAdminDb();
  if (!db) throw new Error('Database not configured');

  const safeName = params.name.trim().slice(0, 60) || 'Workspace';
  if (params.workspaceId) {
    const ref = db.collection('rag_workspaces').doc(params.workspaceId);
    const existing = await ref.get();
    if (!existing.exists || (existing.data()?.userId !== params.userId && !params.isAdmin)) {
      throw new WorkspaceNotFoundError();
    }
    const ownerUid = String(existing.data()?.userId || params.userId);
    await ref.update({ name: safeName, updatedAt: FieldValue.serverTimestamp() });
    const d = existing.data() || {};
    return {
      id: ref.id,
      userId: ownerUid,
      name: safeName,
      docCount: Number(d.docCount || 0),
      chunkCount: Number(d.chunkCount || 0),
      activeVersion: typeof d.activeVersion === 'string' ? d.activeVersion : undefined,
    };
  }

  if (typeof params.maxWorkspaces === 'number' && params.maxWorkspaces > 0) {
    const cap = params.maxWorkspaces;
    const newRef = db.collection('rag_workspaces').doc();
    await db.runTransaction(async (tx) => {
      const existingQuery = db
        .collection('rag_workspaces')
        .where('userId', '==', params.userId)
        .select();
      const existingSnap = await tx.get(existingQuery);
      if (existingSnap.size >= cap) {
        throw new WorkspaceLimitError(`Workspace limit reached (${cap} max on your current plan).`);
      }
      tx.set(newRef, {
        userId: params.userId,
        name: safeName,
        docCount: 0,
        chunkCount: 0,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
    });
    return { id: newRef.id, userId: params.userId, name: safeName, docCount: 0, chunkCount: 0 };
  }

  const ref = await db.collection('rag_workspaces').add({
    userId: params.userId,
    name: safeName,
    docCount: 0,
    chunkCount: 0,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });
  return { id: ref.id, userId: params.userId, name: safeName, docCount: 0, chunkCount: 0 };
}

export async function deleteRagWorkspace(
  userId: string,
  workspaceId: string,
  isAdmin = false
): Promise<boolean> {
  const db = getAdminDb();
  if (!db) return false;
  const wsRef = db.collection('rag_workspaces').doc(workspaceId);
  const wsSnap = await wsRef.get();
  if (!wsSnap.exists || (wsSnap.data()?.userId !== userId && !isAdmin)) return false;

  // Loop-delete ALL chunks, eval cases, orphaned widgets, and orphaned leads (no 300 cap)
  await deleteQueryInBatches(db.collection('rag_chunks').where('workspaceId', '==', workspaceId));
  await deleteQueryInBatches(
    db.collection('rag_eval_cases').where('workspaceId', '==', workspaceId)
  );
  await deleteQueryInBatches(db.collection('rag_widgets').where('workspaceId', '==', workspaceId));
  await deleteQueryInBatches(db.collection('rag_leads').where('workspaceId', '==', workspaceId));
  await wsRef.delete();
  return true;
}

export async function deleteRagWidgetCascade(
  userId: string,
  widgetId: string,
  isAdmin = false
): Promise<boolean> {
  const db = getAdminDb();
  if (!db) return false;
  const widgetRef = db.collection('rag_widgets').doc(widgetId);
  const widgetSnap = await widgetRef.get();
  if (!widgetSnap.exists || (widgetSnap.data()?.userId !== userId && !isAdmin)) return false;

  await deleteQueryInBatches(db.collection('rag_leads').where('widgetId', '==', widgetId));
  await widgetRef.delete();
  return true;
}

/**
 * Non-destructive versioned vector sync:
 * 1) Writes all new chunks tagged with a fresh `syncVersion` in batches <= 400.
 * 2) Atomically flips `rag_workspaces/{id}.activeVersion = syncVersion`.
 * 3) Deletes all old/legacy chunks (`syncVersion !== activeVersion`) in batches of 400.
 */
export async function syncChunksToFirestoreVectors(params: {
  userId: string;
  workspaceId: string;
  docCount: number;
  isAdmin?: boolean;
  chunks: Array<{
    id: number;
    label: string;
    heading: string;
    text: string;
    aclTag: RagAclTag;
    vector: number[];
  }>;
}): Promise<{ syncedCount: number; syncVersion: string; deletedOldCount: number }> {
  const db = getAdminDb();
  if (!db) throw new Error('Database not configured');

  const wsRef = db.collection('rag_workspaces').doc(params.workspaceId);
  const wsSnap = await wsRef.get();
  if (!wsSnap.exists || (wsSnap.data()?.userId !== params.userId && !params.isAdmin)) {
    throw new WorkspaceNotFoundError();
  }
  const ownerUid = String(wsSnap.data()?.userId || params.userId);

  const safeChunks = params.chunks
    .filter((c) => isValidEmbeddingVector(c.vector))
    .slice(0, MAX_CHUNKS_PER_SYNC);

  const syncVersion = crypto.randomUUID();

  // Phase 1: Write all new chunks under the new syncVersion in batches <= 400
  for (let i = 0; i < safeChunks.length; i += FIRESTORE_BATCH_SIZE) {
    const slice = safeChunks.slice(i, i + FIRESTORE_BATCH_SIZE);
    const writeBatch = db.batch();
    for (const ch of slice) {
      const ref = db.collection('rag_chunks').doc();
      writeBatch.set(ref, {
        userId: ownerUid,
        workspaceId: params.workspaceId,
        syncVersion,
        chunkIndex: ch.id,
        label: ch.label.slice(0, 60),
        heading: ch.heading.slice(0, 120),
        text: ch.text.slice(0, 1200),
        aclTag: ch.aclTag,
        modelId: EMBEDDING_MODEL_ID,
        dim: EMBEDDING_DIM,
        embedding: FieldValue.vector(l2Normalize(ch.vector)),
        createdAt: FieldValue.serverTimestamp(),
      });
    }
    await writeBatch.commit();
  }

  // Phase 2: Switch activeVersion pointer transactionally only after every new chunk is persisted
  await db.runTransaction(async (tx) => {
    const latestWs = await tx.get(wsRef);
    if (!latestWs.exists || (latestWs.data()?.userId !== params.userId && !params.isAdmin)) {
      throw new WorkspaceNotFoundError();
    }
    tx.update(wsRef, {
      activeVersion: syncVersion,
      docCount: params.docCount,
      chunkCount: safeChunks.length,
      updatedAt: FieldValue.serverTimestamp(),
    });
  });

  // Phase 3: Delete stale chunks only while this syncVersion remains active (prevents concurrent sync races)
  let deletedOldCount = 0;
  let lastDoc: FirebaseFirestore.QueryDocumentSnapshot | undefined;
  const staleRefs: FirebaseFirestore.DocumentReference[] = [];
  while (true) {
    let q: Query = db
      .collection('rag_chunks')
      .where('workspaceId', '==', params.workspaceId)
      .select('syncVersion')
      .limit(FIRESTORE_BATCH_SIZE);
    if (lastDoc) q = q.startAfter(lastDoc);
    const snap = await q.get();
    if (snap.empty) break;
    for (const doc of snap.docs) {
      if (doc.data()?.syncVersion !== syncVersion) {
        staleRefs.push(doc.ref);
      }
    }
    lastDoc = snap.docs[snap.docs.length - 1];
    if (snap.size < FIRESTORE_BATCH_SIZE) break;
  }

  for (let i = 0; i < staleRefs.length; i += FIRESTORE_BATCH_SIZE) {
    const slice = staleRefs.slice(i, i + FIRESTORE_BATCH_SIZE);
    const stillActive = await db.runTransaction(async (tx) => {
      const latestWs = await tx.get(wsRef);
      if (!latestWs.exists || latestWs.data()?.activeVersion !== syncVersion) {
        return false;
      }
      for (const ref of slice) tx.delete(ref);
      return true;
    });
    if (!stillActive) break;
    deletedOldCount += slice.length;
  }

  return { syncedCount: safeChunks.length, syncVersion, deletedOldCount };
}

/**
 * Runs native Firestore kNN vector search (`findNearest`, COSINE) scoped to a single
 * workspace and optional ACL tag (`public` for embedded website widgets / WhatsApp bots).
 * Filters to the workspace's `activeVersion` (also accepting legacy chunks without `syncVersion`).
 */
export async function searchFirestoreVectors(params: {
  workspaceId: string;
  queryVector: number[];
  aclTag?: RagAclTag;
  activeVersion?: string;
  topK?: number;
}): Promise<{ hits: VectorSearchHit[]; needsIndex?: boolean }> {
  const db = getAdminDb();
  if (!db) return { hits: [] };
  if (!isValidEmbeddingVector(params.queryVector)) return { hits: [] };

  let activeVersion = params.activeVersion;
  if (activeVersion === undefined) {
    const wsSnap = await db.collection('rag_workspaces').doc(params.workspaceId).get();
    const rawVersion = wsSnap.data()?.activeVersion;
    activeVersion = typeof rawVersion === 'string' && rawVersion ? rawVersion : undefined;
  }

  let baseQuery: Query = db.collection('rag_chunks').where('workspaceId', '==', params.workspaceId);

  if (params.aclTag) {
    baseQuery = baseQuery.where('aclTag', '==', params.aclTag);
  }

  const desiredK = Math.min(10, Math.max(1, params.topK ?? 5));
  const fetchK = activeVersion ? Math.min(25, desiredK * 2) : desiredK;

  try {
    const snap = await baseQuery
      .findNearest({
        vectorField: 'embedding',
        queryVector: FieldValue.vector(l2Normalize(params.queryVector)),
        limit: fetchK,
        distanceMeasure: 'COSINE',
        distanceResultField: '_distance',
      })
      .get();

    const hits: VectorSearchHit[] = [];
    for (const doc of snap.docs) {
      const d = doc.data();
      const docAcl = (d.aclTag as RagAclTag) || 'public';
      if (docAcl === 'quarantined' && params.aclTag !== 'quarantined') continue;
      // Accept current activeVersion OR legacy chunks missing syncVersion
      if (activeVersion && typeof d.syncVersion === 'string' && d.syncVersion !== activeVersion) {
        continue;
      }
      const distance = typeof d._distance === 'number' ? d._distance : 0.5;
      // Cosine distance ranges 0 (identical) .. 2 (opposite)
      const sim = Math.max(0, Math.min(1, 1 - distance));
      hits.push({
        id: Number(d.chunkIndex || 1),
        label: String(d.label || 'Source'),
        heading: String(d.heading || ''),
        text: String(d.text || ''),
        aclTag: docAcl,
        score: Math.round(sim * 100),
      });
      if (hits.length >= desiredK) break;
    }
    return { hits };
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (msg.includes('FAILED_PRECONDITION') || msg.toLowerCase().includes('index')) {
      return { hits: [], needsIndex: true };
    }
    throw err;
  }
}
