import { FieldValue, type Query } from 'firebase-admin/firestore';
import { getAdminDb } from '@/lib/firebase/admin';
import { EMBEDDING_DIM, EMBEDDING_MODEL_ID } from '@/lib/agent/rag/vectorStore';

export type RagAclTag = 'public' | 'sales' | 'hr' | 'internal';

export interface CloudWorkspaceRecord {
  id: string;
  userId: string;
  name: string;
  docCount: number;
  chunkCount: number;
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

const MAX_CHUNKS_PER_SYNC = 100;

export async function listUserRagWorkspaces(userId: string): Promise<CloudWorkspaceRecord[]> {
  const db = getAdminDb();
  if (!db) return [];
  const snap = await db
    .collection('rag_workspaces')
    .where('userId', '==', userId)
    .limit(25)
    .get();

  return snap.docs.map((doc) => {
    const d = doc.data();
    return {
      id: doc.id,
      userId: String(d.userId || ''),
      name: String(d.name || 'Workspace'),
      docCount: Number(d.docCount || 0),
      chunkCount: Number(d.chunkCount || 0),
      updatedAt:
        d.updatedAt && typeof d.updatedAt.toDate === 'function'
          ? d.updatedAt.toDate().toISOString()
          : undefined,
    };
  });
}

export async function upsertRagWorkspace(params: {
  userId: string;
  name: string;
  workspaceId?: string;
}): Promise<CloudWorkspaceRecord> {
  const db = getAdminDb();
  if (!db) throw new Error('Database not configured');

  const safeName = params.name.trim().slice(0, 60) || 'Workspace';
  if (params.workspaceId) {
    const ref = db.collection('rag_workspaces').doc(params.workspaceId);
    const existing = await ref.get();
    if (!existing.exists || existing.data()?.userId !== params.userId) {
      throw new Error('Workspace not found');
    }
    await ref.update({ name: safeName, updatedAt: FieldValue.serverTimestamp() });
    const d = existing.data() || {};
    return {
      id: ref.id,
      userId: params.userId,
      name: safeName,
      docCount: Number(d.docCount || 0),
      chunkCount: Number(d.chunkCount || 0),
    };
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

export async function deleteRagWorkspace(userId: string, workspaceId: string): Promise<boolean> {
  const db = getAdminDb();
  if (!db) return false;
  const wsRef = db.collection('rag_workspaces').doc(workspaceId);
  const wsSnap = await wsRef.get();
  if (!wsSnap.exists || wsSnap.data()?.userId !== userId) return false;

  // Delete chunks in bounded batches
  const chunksSnap = await db
    .collection('rag_chunks')
    .where('workspaceId', '==', workspaceId)
    .limit(300)
    .get();
  const batch = db.batch();
  for (const doc of chunksSnap.docs) batch.delete(doc.ref);
  batch.delete(wsRef);
  await batch.commit();
  return true;
}

export async function syncChunksToFirestoreVectors(params: {
  userId: string;
  workspaceId: string;
  docCount: number;
  chunks: Array<{
    id: number;
    label: string;
    heading: string;
    text: string;
    aclTag: RagAclTag;
    vector: number[];
  }>;
}): Promise<{ syncedCount: number }> {
  const db = getAdminDb();
  if (!db) throw new Error('Database not configured');

  const wsRef = db.collection('rag_workspaces').doc(params.workspaceId);
  const wsSnap = await wsRef.get();
  if (!wsSnap.exists || wsSnap.data()?.userId !== params.userId) {
    throw new Error('Workspace not found');
  }

  const safeChunks = params.chunks
    .filter((c) => Array.isArray(c.vector) && c.vector.length === EMBEDDING_DIM)
    .slice(0, MAX_CHUNKS_PER_SYNC);

  // Replace existing chunks for this workspace cleanly
  const oldSnap = await db
    .collection('rag_chunks')
    .where('workspaceId', '==', params.workspaceId)
    .limit(300)
    .get();

  const deleteBatch = db.batch();
  for (const doc of oldSnap.docs) deleteBatch.delete(doc.ref);
  await deleteBatch.commit();

  const writeBatch = db.batch();
  for (const ch of safeChunks) {
    const ref = db.collection('rag_chunks').doc();
    writeBatch.set(ref, {
      userId: params.userId,
      workspaceId: params.workspaceId,
      chunkIndex: ch.id,
      label: ch.label.slice(0, 60),
      heading: ch.heading.slice(0, 120),
      text: ch.text.slice(0, 1200),
      aclTag: ch.aclTag,
      modelId: EMBEDDING_MODEL_ID,
      dim: EMBEDDING_DIM,
      embedding: FieldValue.vector(ch.vector),
      createdAt: FieldValue.serverTimestamp(),
    });
  }
  writeBatch.update(wsRef, {
    docCount: params.docCount,
    chunkCount: safeChunks.length,
    updatedAt: FieldValue.serverTimestamp(),
  });
  await writeBatch.commit();

  return { syncedCount: safeChunks.length };
}

/**
 * Runs native Firestore kNN vector search (`findNearest`, COSINE) scoped to a single
 * workspace and optional ACL tag (`public` for embedded website widgets / WhatsApp bots).
 */
export async function searchFirestoreVectors(params: {
  workspaceId: string;
  queryVector: number[];
  aclTag?: RagAclTag;
  topK?: number;
}): Promise<{ hits: VectorSearchHit[]; needsIndex?: boolean }> {
  const db = getAdminDb();
  if (!db) return { hits: [] };
  if (params.queryVector.length !== EMBEDDING_DIM) return { hits: [] };

  let baseQuery: Query = db
    .collection('rag_chunks')
    .where('workspaceId', '==', params.workspaceId);

  if (params.aclTag) {
    baseQuery = baseQuery.where('aclTag', '==', params.aclTag);
  }

  try {
    const snap = await baseQuery
      .findNearest({
        vectorField: 'embedding',
        queryVector: FieldValue.vector(params.queryVector),
        limit: Math.min(10, Math.max(1, params.topK ?? 5)),
        distanceMeasure: 'COSINE',
        distanceResultField: '_distance',
      })
      .get();

    const hits: VectorSearchHit[] = snap.docs.map((doc) => {
      const d = doc.data();
      const distance = typeof d._distance === 'number' ? d._distance : 0.5;
      // Cosine distance ranges 0 (identical) .. 2 (opposite)
      const sim = Math.max(0, Math.min(1, 1 - distance));
      return {
        id: Number(d.chunkIndex || 1),
        label: String(d.label || 'Source'),
        heading: String(d.heading || ''),
        text: String(d.text || ''),
        aclTag: (d.aclTag as RagAclTag) || 'public',
        score: Math.round(sim * 100),
      };
    });
    return { hits };
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (msg.includes('FAILED_PRECONDITION') || msg.toLowerCase().includes('index')) {
      return { hits: [], needsIndex: true };
    }
    throw err;
  }
}
