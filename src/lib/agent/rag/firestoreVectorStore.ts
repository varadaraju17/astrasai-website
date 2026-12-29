import crypto from 'node:crypto';
import { FieldValue, type Query } from 'firebase-admin/firestore';
import { getAdminDb } from '@/lib/firebase/admin';
import {
  resolveDocumentVersion,
  type VersionedDocumentRecord,
} from '@/lib/agent/rag/docVersioning';
import { l2Normalize, fuseRankingsRrf } from '@/lib/agent/rag/rrf';
import { retrieveChunksForQuery } from '@/lib/agent/skills/ragEngine';
import { EMBEDDING_DIM, EMBEDDING_MODEL_ID } from '@/lib/agent/rag/vectorStore';
import { isRoleAtLeast } from '@/lib/workspace/rbac';
import { memberDocId } from '@/lib/workspace/store';
import type { WorkspaceMemberRecord } from '@/lib/workspace/types';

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

async function deleteQueryInBatches(
  db: NonNullable<ReturnType<typeof getAdminDb>>,
  baseQuery: Query
): Promise<number> {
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
      d.deletionPending !== true &&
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
  allowLinkedWorkspaceMember = false,
  database = getAdminDb(),
  personalOnly = false
): Promise<boolean> {
  if (!database) return false;
  const db = database;
  const wsRef = db.collection('rag_workspaces').doc(workspaceId);
  const authorized = await db.runTransaction(async (tx) => {
    const snapshot = await tx.get(wsRef);
    const data = snapshot.data();
    if (!snapshot.exists || (personalOnly && data?.enterpriseWorkspaceId)) return false;
    const linked = typeof data?.enterpriseWorkspaceId === 'string';
    if (!(data?.userId === userId || isAdmin || (allowLinkedWorkspaceMember && linked))) {
      return false;
    }
    tx.update(wsRef, { deletionPending: true });
    return true;
  });
  if (!authorized) return false;

  await deleteQueryInBatches(
    db,
    db.collection('rag_chunks').where('workspaceId', '==', workspaceId)
  );
  await deleteQueryInBatches(
    db,
    db.collection('rag_eval_cases').where('workspaceId', '==', workspaceId)
  );
  await deleteQueryInBatches(
    db,
    db.collection('rag_widgets').where('workspaceId', '==', workspaceId)
  );
  await deleteQueryInBatches(
    db,
    db.collection('rag_leads').where('workspaceId', '==', workspaceId)
  );
  await deleteQueryInBatches(db, wsRef.collection('document_versions'));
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

  await deleteQueryInBatches(db, db.collection('rag_leads').where('widgetId', '==', widgetId));
  await widgetRef.delete();
  return true;
}

/**
 * Publish chunks and the active-version pointer in the same transaction.
 * Cleanup targets the exact version replaced by that transaction.
 */
export async function syncChunksToFirestoreVectors(params: {
  userId: string;
  workspaceId: string;
  docCount: number;
  docKey: string;
  versionContent: string;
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
}): Promise<{
  syncedCount: number;
  syncVersion: string;
  deletedOldCount: number;
  versionInfo: { record: VersionedDocumentRecord; duplicate: boolean };
}> {
  const db = getAdminDb();
  if (!db) throw new Error('Database not configured');

  const wsRef = db.collection('rag_workspaces').doc(params.workspaceId);
  const docId = crypto.createHash('sha256').update(params.docKey).digest('hex');
  const versionRef = wsRef.collection('document_versions').doc(docId);
  const safeChunks = params.chunks
    .filter((c) => isValidEmbeddingVector(c.vector))
    .slice(0, MAX_CHUNKS_PER_SYNC);
  if (!safeChunks.length) throw new Error('No valid chunks to publish.');

  const syncVersion = crypto.randomUUID();
  const chunkRefs = safeChunks.map(() => db.collection('rag_chunks').doc());

  const { replacedVersion, versionInfo } = await db.runTransaction(async (tx) => {
    const currentWs = await tx.get(wsRef);
    const data = currentWs.data();
    if (!currentWs.exists || data?.deletionPending === true) throw new WorkspaceNotFoundError();
    const linkedId: unknown = data?.enterpriseWorkspaceId;
    if (linkedId) {
      if (
        typeof linkedId !== 'string' ||
        linkedId.includes('/') ||
        !params.allowLinkedWorkspaceMember
      ) {
        throw new WorkspaceNotFoundError();
      }
      const [workspace, membership] = await tx.getAll(
        db.collection('workspaces').doc(linkedId),
        db.collection('workspace_members').doc(memberDocId(linkedId, params.userId))
      );
      const member = membership.data() as WorkspaceMemberRecord | undefined;
      const role = member?.role ?? (params.isAdmin && !membership.exists ? 'admin' : 'viewer');
      if (!workspace.exists || !isRoleAtLeast(role, 'editor')) {
        throw new WorkspaceNotFoundError();
      }
    } else if (data?.userId !== params.userId && !params.isAdmin) {
      throw new WorkspaceNotFoundError();
    }
    const ownerUid = String(data?.userId || params.userId);
    const prior = (await tx.get(versionRef)).data() as VersionedDocumentRecord | undefined;
    const versionInfo = resolveDocumentVersion(
      prior ? [prior] : [],
      params.docKey,
      params.versionContent
    );
    if (!versionInfo.duplicate) tx.set(versionRef, versionInfo.record);

    safeChunks.forEach((ch, index) => {
      tx.set(chunkRefs[index], {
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
    });
    tx.update(wsRef, {
      activeVersion: syncVersion,
      docCount: params.docCount,
      chunkCount: safeChunks.length,
      updatedAt: FieldValue.serverTimestamp(),
    });
    return {
      replacedVersion: typeof data?.activeVersion === 'string' ? data.activeVersion : null,
      versionInfo: { record: versionInfo.record, duplicate: versionInfo.duplicate },
    };
  });

  let deletedOldCount = 0;
  try {
    let lastDoc: FirebaseFirestore.QueryDocumentSnapshot | undefined;
    while (true) {
      let query: Query = db
        .collection('rag_chunks')
        .where('workspaceId', '==', params.workspaceId)
        .select('syncVersion')
        .limit(FIRESTORE_BATCH_SIZE);
      if (lastDoc) query = query.startAfter(lastDoc);
      const page = await query.get();
      const replaced = page.docs.filter(
        (doc) => (doc.data().syncVersion ?? null) === replacedVersion
      );
      if (replaced.length) {
        const batch = db.batch();
        for (const doc of replaced) batch.delete(doc.ref);
        await batch.commit();
        deletedOldCount += replaced.length;
      }
      if (page.size < FIRESTORE_BATCH_SIZE) break;
      lastDoc = page.docs[page.docs.length - 1];
    }
  } catch {
    // The new version is already committed. A cleanup failure must not report a failed publish.
  }

  return { syncedCount: safeChunks.length, syncVersion, deletedOldCount, versionInfo };
}

/**
 * Runs native Firestore kNN vector search (`findNearest`, COSINE) scoped to a single
 * workspace and optional ACL tag (`public` for embedded website widgets / WhatsApp bots).
 * Uses the workspace's active version when present and supports legacy workspaces without one.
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

/** Public channels can only ground answers in an active, non-confidential KB. */
export async function canUsePublicRagWorkspace(workspaceId: string): Promise<boolean> {
  if (!workspaceId || workspaceId.includes('/')) return false;
  const db = getAdminDb();
  if (!db) return false;

  try {
    const kb = (await db.collection('rag_workspaces').doc(workspaceId).get()).data();
    if (!kb || kb.deletionPending === true) return false;
    const linkedId: unknown = kb.enterpriseWorkspaceId;
    if (linkedId === undefined || linkedId === null || linkedId === '') return true;
    if (typeof linkedId !== 'string' || linkedId.includes('/')) return false;

    const linked = (await db.collection('workspaces').doc(linkedId).get()).data();
    return linked?.quota?.confidentialOnly === false;
  } catch {
    return false;
  }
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
    const workspace = wsSnap.data();
    if (!workspace || workspace.deletionPending === true) return { hits: [] };
    const rawVersion = workspace.activeVersion;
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
      if (activeVersion && d.syncVersion !== activeVersion) {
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
