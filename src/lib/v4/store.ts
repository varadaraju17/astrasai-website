import crypto from 'node:crypto';
import { FieldValue } from 'firebase-admin/firestore';
import { getAdminDb } from '@/lib/firebase/admin';
import { canAccessProjectResource } from '@/lib/v4/projectExport';
import { redactPiiText, scanForPromptInjection } from '@/lib/agent/rag/piiGuard';
import {
  normalizeMemoryFactKey,
  type AgentMemoryRecord,
  type ConversationMessageRecord,
  type ConversationRecord,
  type ConversationRole,
  type MemoryScope as FoundationMemoryScope,
  type ProjectRecord,
  type ProjectVisibility,
} from '@/lib/v4/foundation';

export type MemoryScope = 'conversation' | FoundationMemoryScope;
export type MemorySensitivity = 'public' | 'internal' | 'confidential';

export interface ScopedAgentMemoryRecord extends Omit<AgentMemoryRecord, 'scope'> {
  scope: MemoryScope;
  sensitivity?: MemorySensitivity;
  conversationId?: string;
}

export class MemoryPolicyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MemoryPolicyError';
  }
}

export class ResourceNotFoundError extends Error {
  constructor(message = 'Resource not found.') {
    super(message);
    this.name = 'ResourceNotFoundError';
  }
}

function toIso(value: unknown): string {
  if (typeof value === 'string') return value;
  if (value && typeof (value as { toDate?: () => Date }).toDate === 'function') {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  return new Date(0).toISOString();
}

export async function createProject(params: {
  orgId: string;
  workspaceId: string;
  name: string;
  description: string;
  visibility: ProjectVisibility;
  createdBy: string;
}): Promise<ProjectRecord> {
  const db = getAdminDb();
  if (!db) throw new Error('Database not configured.');
  const now = new Date().toISOString();
  const ref = db.collection('projects').doc();
  const record: ProjectRecord = {
    id: ref.id,
    orgId: params.orgId,
    workspaceId: params.workspaceId,
    name: params.name,
    description: params.description,
    visibility: params.visibility,
    createdBy: params.createdBy,
    createdAt: now,
    updatedAt: now,
  };
  await ref.set(record);
  return record;
}

export async function listProjects(
  workspaceId: string,
  viewerUid: string,
  options: { limit?: number } = {}
): Promise<ProjectRecord[]> {
  const db = getAdminDb();
  if (!db) return [];
  const cap = Math.min(100, Math.max(1, options.limit ?? 50));
  const snap = await db
    .collection('projects')
    .where('workspaceId', '==', workspaceId)
    .limit(cap)
    .get();
  return snap.docs
    .map((doc) => doc.data() as ProjectRecord)
    .filter((p) => p.visibility !== 'private' || p.createdBy === viewerUid)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function getProjectById(projectId: string): Promise<ProjectRecord | null> {
  const db = getAdminDb();
  if (!db) return null;
  const snap = await db.collection('projects').doc(projectId).get();
  return snap.exists ? (snap.data() as ProjectRecord) : null;
}

function canUseProject(
  project: ProjectRecord | null,
  workspaceId: string,
  userId: string
): boolean {
  return Boolean(
    project &&
    canAccessProjectResource({
      projectWorkspaceId: project.workspaceId,
      userWorkspaceIds: [workspaceId],
      actorUid: userId,
      ownerUid: project.createdBy,
      visibility: project.visibility,
    })
  );
}

/** Call after authorizing the workspace, when one is present. */
export async function canUseProjectLink(params: {
  projectId?: string;
  workspaceId?: string;
  userId: string;
}): Promise<boolean> {
  if (!params.projectId) return true;
  if (!params.workspaceId || params.projectId.includes('/')) return false;
  const project = await getProjectById(params.projectId);
  return canUseProject(project, params.workspaceId, params.userId);
}

export async function deleteProject(projectId: string): Promise<boolean> {
  const db = getAdminDb();
  if (!db) return false;
  const ref = db.collection('projects').doc(projectId);
  const snap = await ref.get();
  if (!snap.exists) return false;
  await ref.delete();
  return true;
}

export async function createConversation(params: {
  userId: string;
  title: string;
  workspaceId?: string;
  orgId?: string;
  projectId?: string;
  agentId?: string;
}): Promise<ConversationRecord> {
  const db = getAdminDb();
  if (!db) throw new Error('Database not configured.');
  const now = new Date().toISOString();
  const ref = db.collection('conversations').doc();
  const record: ConversationRecord = {
    id: ref.id,
    userId: params.userId,
    title: params.title,
    messageCount: 0,
    ...(params.workspaceId ? { workspaceId: params.workspaceId } : {}),
    ...(params.orgId ? { orgId: params.orgId } : {}),
    ...(params.projectId ? { projectId: params.projectId } : {}),
    ...(params.agentId ? { agentId: params.agentId } : {}),
    createdAt: now,
    updatedAt: now,
  };
  await ref.set(record);
  return record;
}

export async function getConversationById(
  conversationId: string
): Promise<ConversationRecord | null> {
  const db = getAdminDb();
  if (!db) return null;
  const snap = await db.collection('conversations').doc(conversationId).get();
  return snap.exists ? (snap.data() as ConversationRecord) : null;
}

async function filterProjectLinkedRecords<T extends { projectId?: string }>(
  records: T[],
  workspaceId: string | undefined,
  userId: string
): Promise<T[]> {
  const projectIds = [
    ...new Set(
      records.flatMap(({ projectId }) => (projectId && !projectId.includes('/') ? [projectId] : []))
    ),
  ];
  const db = getAdminDb();
  const projects = new Map<string, ProjectRecord>();
  if (workspaceId && db && projectIds.length) {
    const linked = await db.getAll(...projectIds.map((id) => db.collection('projects').doc(id)));
    for (const doc of linked) {
      if (doc.exists) projects.set(doc.id, doc.data() as ProjectRecord);
    }
  }
  return records.filter(
    ({ projectId }) =>
      !projectId ||
      Boolean(workspaceId && canUseProject(projects.get(projectId) ?? null, workspaceId, userId))
  );
}

export async function listConversations(params: {
  userId: string;
  workspaceId?: string;
  projectId?: string;
  limit?: number;
}): Promise<ConversationRecord[]> {
  const db = getAdminDb();
  if (!db) return [];
  const cap = Math.min(100, Math.max(1, params.limit ?? 50));
  const baseQuery = params.workspaceId
    ? db.collection('conversations').where('workspaceId', '==', params.workspaceId)
    : db.collection('conversations').where('userId', '==', params.userId);
  const snap = await baseQuery.limit(cap).get();
  const scoped = snap.docs
    .map((doc) => doc.data() as ConversationRecord)
    .filter((conversation) => {
      if ((conversation.workspaceId || undefined) !== params.workspaceId) return false;
      return !params.projectId || conversation.projectId === params.projectId;
    });

  const visible = await filterProjectLinkedRecords(scoped, params.workspaceId, params.userId);
  return visible.sort((a, b) => toIso(b.updatedAt).localeCompare(toIso(a.updatedAt)));
}

export async function appendConversationMessage(params: {
  conversationId: string;
  userId: string;
  role: ConversationRole;
  content: string;
  modelId?: string;
  tokensUsed?: number;
  citations?: number[];
}): Promise<ConversationMessageRecord> {
  const db = getAdminDb();
  if (!db) throw new Error('Database not configured.');
  const now = new Date().toISOString();
  const convRef = db.collection('conversations').doc(params.conversationId);
  const msgRef = db.collection('conversation_messages').doc();
  const record: ConversationMessageRecord = {
    id: msgRef.id,
    conversationId: params.conversationId,
    userId: params.userId,
    role: params.role,
    content: params.content,
    ...(params.modelId ? { modelId: params.modelId } : {}),
    ...(typeof params.tokensUsed === 'number' ? { tokensUsed: params.tokensUsed } : {}),
    ...(params.citations?.length ? { citations: params.citations } : {}),
    createdAt: now,
  };
  await db.runTransaction(async (tx) => {
    const convSnap = await tx.get(convRef);
    if (!convSnap.exists) throw new ResourceNotFoundError('Conversation not found.');
    tx.set(msgRef, record);
    tx.update(convRef, {
      messageCount: FieldValue.increment(1),
      updatedAt: now,
    });
  });
  return record;
}

export async function listConversationMessages(
  conversationId: string,
  limit = 100
): Promise<ConversationMessageRecord[]> {
  const db = getAdminDb();
  if (!db) return [];
  const cap = Math.min(200, Math.max(1, limit));
  const snap = await db
    .collection('conversation_messages')
    .where('conversationId', '==', conversationId)
    .limit(cap)
    .get();
  return snap.docs
    .map((d) => d.data() as ConversationMessageRecord)
    .sort((a, b) => toIso(a.createdAt).localeCompare(toIso(b.createdAt)));
}

export async function deleteConversation(conversationId: string): Promise<boolean> {
  const db = getAdminDb();
  if (!db) return false;
  const convRef = db.collection('conversations').doc(conversationId);
  const convSnap = await convRef.get();
  if (!convSnap.exists) return false;

  while (true) {
    const msgs = await db
      .collection('conversation_messages')
      .where('conversationId', '==', conversationId)
      .limit(200)
      .get();
    if (msgs.empty) break;
    const batch = db.batch();
    for (const d of msgs.docs) batch.delete(d.ref);
    await batch.commit();
    if (msgs.size < 200) break;
  }
  await convRef.delete();
  return true;
}

function sanitizeMemoryFact(rawFact: string): string {
  const scan = scanForPromptInjection(rawFact);
  if (!scan.safe) {
    throw new MemoryPolicyError('Memory entry rejected due to potential prompt injection.');
  }
  const redacted = redactPiiText(scan.sanitizedText, { redactEmails: true });
  const cleanFact = redacted.redactedText.trim();
  if (cleanFact.length < 4) {
    throw new MemoryPolicyError('Memory fact is empty after safety filtering.');
  }
  return cleanFact;
}

/** Returns true when a memory record has an `expiresAt` timestamp at or before `nowMs`. */
export function isMemoryExpired(
  mem: Pick<ScopedAgentMemoryRecord, 'expiresAt'>,
  nowMs: number = Date.now()
): boolean {
  if (!mem.expiresAt) return false;
  const expiresMs = Date.parse(mem.expiresAt);
  return Number.isFinite(expiresMs) && expiresMs <= nowMs;
}

/**
 * Purely returns a corrected copy of a memory record after scanning for prompt
 * injection and redacting PII from `newFact`.
 */
export function correctMemoryFact<T extends ScopedAgentMemoryRecord>(
  mem: T,
  newFact: string,
  nowIso: string = new Date().toISOString()
): T {
  const cleanFact = sanitizeMemoryFact(newFact);
  return {
    ...mem,
    fact: cleanFact,
    updatedAt: nowIso,
  };
}

export async function saveAgentMemory(params: {
  scope: MemoryScope;
  ownerUid: string;
  workspaceId?: string;
  orgId?: string;
  projectId?: string;
  agentId?: string;
  conversationId?: string;
  sensitivity?: MemorySensitivity;
  fact: string;
  sourceRef?: string;
  ttlDays?: number;
}): Promise<ScopedAgentMemoryRecord> {
  const db = getAdminDb();
  if (!db) throw new Error('Database not configured.');

  const cleanFact = sanitizeMemoryFact(params.fact);

  const factKey = crypto
    .createHash('sha256')
    .update(
      JSON.stringify([
        params.scope,
        params.workspaceId ?? params.ownerUid,
        params.projectId ?? '',
        params.agentId ?? '',
        params.conversationId ?? '',
        normalizeMemoryFactKey(cleanFact),
      ])
    )
    .digest('hex')
    .slice(0, 32);

  const now = new Date().toISOString();
  const expiresAt = params.ttlDays
    ? new Date(Date.now() + params.ttlDays * 86_400_000).toISOString()
    : undefined;
  const ref = db.collection('agent_memories').doc(factKey);
  const record: ScopedAgentMemoryRecord = {
    id: ref.id,
    scope: params.scope,
    ownerUid: params.ownerUid,
    fact: cleanFact,
    ...(params.workspaceId ? { workspaceId: params.workspaceId } : {}),
    ...(params.orgId ? { orgId: params.orgId } : {}),
    ...(params.projectId ? { projectId: params.projectId } : {}),
    ...(params.agentId ? { agentId: params.agentId } : {}),
    ...(params.conversationId ? { conversationId: params.conversationId } : {}),
    ...(params.sensitivity ? { sensitivity: params.sensitivity } : {}),
    ...(params.sourceRef ? { sourceRef: params.sourceRef } : {}),
    consentedAt: now,
    ...(expiresAt ? { expiresAt } : {}),
    createdAt: now,
    updatedAt: now,
  };
  await ref.set(record, { merge: true });
  return record;
}

export async function getAgentMemoryById(
  memoryId: string
): Promise<ScopedAgentMemoryRecord | null> {
  const db = getAdminDb();
  if (!db) return null;
  const snap = await db.collection('agent_memories').doc(memoryId).get();
  return snap.exists ? (snap.data() as ScopedAgentMemoryRecord) : null;
}

export async function listAgentMemories(params: {
  ownerUid: string;
  workspaceId?: string;
  projectId?: string;
  agentId?: string;
  limit?: number;
}): Promise<AgentMemoryRecord[]> {
  const db = getAdminDb();
  if (!db) return [];
  const cap = Math.min(100, Math.max(1, params.limit ?? 50));
  const baseQuery = params.workspaceId
    ? db.collection('agent_memories').where('workspaceId', '==', params.workspaceId)
    : db.collection('agent_memories').where('ownerUid', '==', params.ownerUid);
  const snap = await baseQuery.limit(cap).get();
  const nowIso = new Date().toISOString();
  const scoped = snap.docs
    .map((doc) => doc.data() as AgentMemoryRecord)
    .filter((memory) => {
      if ((memory.workspaceId || undefined) !== params.workspaceId) return false;
      if (memory.expiresAt && memory.expiresAt <= nowIso) return false;
      if ((memory.projectId || undefined) !== params.projectId) return false;
      if ((memory.agentId || undefined) !== params.agentId) return false;
      return (
        memory.scope === 'workspace' ||
        memory.scope === 'project' ||
        memory.ownerUid === params.ownerUid
      );
    });
  const visible = await filterProjectLinkedRecords(scoped, params.workspaceId, params.ownerUid);
  return visible.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function deleteAgentMemory(memoryId: string): Promise<boolean> {
  const db = getAdminDb();
  if (!db) return false;
  const ref = db.collection('agent_memories').doc(memoryId);
  const snap = await ref.get();
  if (!snap.exists) return false;
  await ref.delete();
  return true;
}
