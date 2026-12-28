import crypto from 'node:crypto';
import { FieldValue, type Query } from 'firebase-admin/firestore';
import { getAdminDb } from '@/lib/firebase/admin';
import { l2Normalize, fuseRankingsRrf } from '@/lib/agent/rag/rrf';
import { retrieveChunksForQuery } from '@/lib/agent/skills/ragEngine';
import { EMBEDDING_DIM, EMBEDDING_MODEL_ID } from '@/lib/agent/rag/vectorStore';

export type RagAclTag = 'public' | 'sales' | 'hr' | 'internal' | 'quarantined';

export interface CloudWorkspaceRecord {
  id: string;
  userId: string;
  name: string;
  docCount: number;
  chunkCount: number;
  activeVersion?: string;
  enterpriseWorkspaceId?: string;
  orgId?: string;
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

export async function getRagWorkspaceById(
  workspaceId: string
): Promise<CloudWorkspaceRecord | null> {
  const db = getAdminDb();
  if (!db) return null;
  const snap = await db.collection('rag_workspaces').doc(workspaceId).get();
  if (!snap.exists) return null;
  const d = snap.data() || {};
  return {
    id: snap.id,
    userId: String(d.userId || ''),
    name: String(d.name || 'Workspace'),
    docCount: Number(d.docCount || 0),
    chunkCount: Number(d.chunkCount || 0),
    activeVersion: typeof d.activeVersion === 'string' ? d.activeVersion : undefined,
    enterpriseWorkspaceId:
      typeof d.enterpriseWorkspaceId === 'string' ? d.enterpriseWorkspaceId : undefined,
    orgId: typeof d.orgId === 'string' ? d.orgId : undefined,
    updatedAt:
      d.updatedAt && typeof d.updatedAt.toDate === 'function'
        ? d.updatedAt.toDate().toISOString()
        : undefined,
  };
}

export async function listUserRagWorkspaces(
  userId: string,
  options: { limit?: number; enterpriseWorkspaceId?: string } = {}
): Promise<CloudWorkspaceRecord[]> {
  const db = getAdminDb();
  if (!db) return [];
  const cap = Math.min(100, Math.max(1, options.limit ?? 25));
  const baseQuery: Query = options.enterpriseWorkspaceId
    ? db
        .collection('rag_workspaces')
        .where('enterpriseWorkspaceId', '==', options.enterpriseWorkspaceId)
    : db.collection('rag_workspaces').where('userId', '==', userId);
  const snap = await baseQuery.orderBy('updatedAt', 'desc').limit(cap).get();

  return snap.docs.map((doc) => {
    const d = doc.data();
    return {
      id: doc.id,
      userId: String(d.userId || ''),
      name: String(d.name || 'Workspace'),
      docCount: Number(d.docCount || 0),
      chunkCount: Number(d.chunkCount || 0),
      activeVersion: typeof d.activeVersion === 'string' ? d.activeVersion : undefined,
      enterpriseWorkspaceId:
        typeof d.enterpriseWorkspaceId === 'string' ? d.enterpriseWorkspaceId : undefined,
      orgId: typeof d.orgId === 'string' ? d.orgId : undefined,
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
  enterpriseWorkspaceId?: string;
  orgId?: string;
  allowLinkedWorkspaceMember?: boolean;
  isAdmin?: boolean;
  maxWorkspaces?: number;
}): Promise<CloudWorkspaceRecord> {
  const db = getAdminDb();
  if (!db) throw new Error('Database not configured');

  const safeName = params.name.trim().slice(0, 60) || 'Workspace';
  if (params.workspaceId) {
    const ref = db.collection('rag_workspaces').doc(params.workspaceId);
    const existing = await ref.get();
    const d = existing.data() || {};
    const existingEntId =
      typeof d.enterpriseWorkspaceId === 'string' ? d.enterpriseWorkspaceId : undefined;
    const isAuthorized =
      existing.exists &&
      (d.userId === params.userId ||
        Boolean(params.isAdmin) ||
        Boolean(params.allowLinkedWorkspaceMember && existingEntId));
    if (!isAuthorized) {
      throw new WorkspaceNotFoundError();
    }
    if (
      params.enterpriseWorkspaceId &&
      existingEntId &&
      params.enterpriseWorkspaceId !== existingEntId
    ) {
      throw new WorkspaceLimitError('Cannot re-link a knowledge base to another workspace.');
    }
    const ownerUid = String(d.userId || params.userId);
    const nextEntId = existingEntId ?? params.enterpriseWorkspaceId;
    const nextOrgId = (typeof d.orgId === 'string' ? d.orgId : undefined) ?? params.orgId;
    const patch: Record<string, unknown> = {
      name: safeName,
      updatedAt: FieldValue.serverTimestamp(),
    };
    if (!existingEntId && params.enterpriseWorkspaceId) {
      patch.enterpriseWorkspaceId = params.enterpriseWorkspaceId;
      if (params.orgId) patch.orgId = params.orgId;
    }
    await ref.update(patch);
    return {
      id: ref.id,
      userId: ownerUid,
      name: safeName,
      docCount: Number(d.docCount || 0),
      chunkCount: Number(d.chunkCount || 0),
      activeVersion: typeof d.activeVersion === 'string' ? d.activeVersion : undefined,
      enterpriseWorkspaceId: nextEntId,
      orgId: nextOrgId,
    };
  }

  const linkFields: Record<string, string> = {};
  if (params.enterpriseWorkspaceId) linkFields.enterpriseWorkspaceId = params.enterpriseWorkspaceId;
  if (params.orgId) linkFields.orgId = params.orgId;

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
        ...linkFields,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
    });
    return {
      id: newRef.id,
      userId: params.userId,
      name: safeName,
      docCount: 0,
      chunkCount: 0,
      ...linkFields,
    };
  }

  const ref = await db.collection('rag_workspaces').add({
    userId: params.userId,
    name: safeName,
    docCount: 0,
    chunkCount: 0,
    ...linkFields,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });
  return {
    id: ref.id,
    userId: params.userId,
    name: safeName,
    docCount: 0,
    chunkCount: 0,
    ...linkFields,
  };
}

export async function deleteRagWorkspace(
  userId: string,
  workspaceId: string,
  isAdmin = false,
  allowLinkedWorkspaceMember = false
): Promise<boolean> {
  const db = getAdminDb();
  if (!db) return false;
  const wsRef = db.collection('rag_workspaces').doc(workspaceId);
  const wsSnap = await wsRef.get();
  const data = wsSnap.data();
  const hasLinkedEnt = typeof data?.enterpriseWorkspaceId === 'string';
  const authorized =
    wsSnap.exists &&
    (data?.userId === userId || isAdmin || (allowLinkedWorkspaceMember && hasLinkedEnt));
  if (!authorized) return false;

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
  isAdmin = false,
  allowLinkedWorkspaceMember = false
): Promise<boolean> {
  const db = getAdminDb();
  if (!db) return false;
  const widgetRef = db.collection('rag_widgets').doc(widgetId);
  const widgetSnap = await widgetRef.get();
  if (!widgetSnap.exists) return false;
  const data = widgetSnap.data();
  if (data?.userId !== userId && !isAdmin && !allowLinkedWorkspaceMember) return false;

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
  allowLinkedWorkspaceMember?: boolean;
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
  const wsData = wsSnap.data();
  const hasLinkedEnt = typeof wsData?.enterpriseWorkspaceId === 'string';
  const authorized =
    wsSnap.exists &&
    (wsData?.userId === params.userId ||
      Boolean(params.isAdmin) ||
      Boolean(params.allowLinkedWorkspaceMember && hasLinkedEnt));
  if (!authorized) {
    throw new WorkspaceNotFoundError();
  }
  const ownerUid = String(wsData?.userId || params.userId);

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
    const latestData = latestWs.data();
    const latestLinked = typeof latestData?.enterpriseWorkspaceId === 'string';
    const latestOk =
      latestWs.exists &&
      (latestData?.userId === params.userId ||
        Boolean(params.isAdmin) ||
        Boolean(params.allowLinkedWorkspaceMember && latestLinked));
    if (!latestOk) {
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
/**
 * Pure RRF fusion of cosine vector candidates + BM25 lexical ranking (0 LLM tokens).
 */
export function hybridMergeVectorAndLexicalHits(
  vectorHits: VectorSearchHit[],
  query: string,
  topK = 5
): VectorSearchHit[] {
  if (vectorHits.length <= 1 || !query.trim()) {
    return vectorHits.slice(0, topK);
  }

  const byIdx = new Map<number, VectorSearchHit>();
  const vectorList = vectorHits.map((h, idx) => {
    const numId = idx + 1;
    byIdx.set(numId, h);
    return { id: numId, score: h.score };
  });

  const ragChunks = vectorHits.map((h, idx) => ({
    id: idx + 1,
    label: h.label,
    heading: h.heading,
    text: h.text,
  }));
  const lexicalResult = retrieveChunksForQuery(ragChunks, query, vectorHits.length);
  const lexicalList = lexicalResult.chunks.map((c) => ({
    id: c.id,
    score: c.score,
  }));

  if (lexicalList.length === 0) {
    return vectorHits.slice(0, topK);
  }

  const fused = fuseRankingsRrf(
    [
      { name: 'vector', weight: 1, items: vectorList },
      { name: 'bm25', weight: 1.15, items: lexicalList },
    ],
    60,
    topK
  );
  return fused
    .map((item) => {
      const hit = byIdx.get(item.id);
      if (!hit) return null;
      const blendedScore = Math.min(99, Math.max(hit.score, item.normalizedScore));
      return { ...hit, score: blendedScore };
    })
    .filter((x): x is VectorSearchHit => x !== null);
}

export async function searchFirestoreVectors(params: {
  workspaceId: string;
  queryVector: number[];
  queryText?: string;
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
  const poolSize = params.queryText ? Math.min(25, Math.max(desiredK * 3, 12)) : desiredK;
  const fetchK = activeVersion ? Math.min(25, poolSize * 2) : poolSize;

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

    const candidates: VectorSearchHit[] = [];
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
      candidates.push({
        id: Number(d.chunkIndex || 1),
        label: String(d.label || 'Source'),
        heading: String(d.heading || ''),
        text: String(d.text || ''),
        aclTag: docAcl,
        score: Math.round(sim * 100),
      });
      if (candidates.length >= poolSize) break;
    }

    const hits = params.queryText
      ? hybridMergeVectorAndLexicalHits(candidates, params.queryText, desiredK)
      : candidates.slice(0, desiredK);
    return { hits };
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (msg.includes('FAILED_PRECONDITION') || msg.toLowerCase().includes('index')) {
      return { hits: [], needsIndex: true };
    }
    throw err;
  }
}
