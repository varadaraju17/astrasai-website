import {
  FieldValue,
  type Firestore,
  type Query,
  type QueryDocumentSnapshot,
} from 'firebase-admin/firestore';
import type { Auth } from 'firebase-admin/auth';
import { accountDeletionRef } from '@/lib/account/deletionMarker';
import { deleteRagWorkspace } from '@/lib/agent/rag/firestoreVectorStore';

export class LastAdminDeletionError extends Error {
  constructor() {
    super('Cannot delete the last administrator account.');
    this.name = 'LastAdminDeletionError';
  }
}

export class AccountOwnsWorkspaceError extends Error {
  constructor() {
    super(
      'Workspace and organization owners must resolve ownership before deleting their account.'
    );
    this.name = 'AccountOwnsWorkspaceError';
  }
}

async function deleteMatching(
  db: Firestore,
  query: Query,
  options: {
    batchSize?: number;
    shouldDelete?: (doc: QueryDocumentSnapshot) => boolean | Promise<boolean>;
  } = {}
): Promise<void> {
  const batchSize = options.batchSize ?? 100;
  let cursor: QueryDocumentSnapshot | undefined;
  while (true) {
    const page = await (cursor ? query.startAfter(cursor) : query).limit(batchSize).get();
    if (page.empty) return;
    const batch = db.batch();
    let removed = 0;
    for (const doc of page.docs) {
      if (options.shouldDelete && !(await options.shouldDelete(doc))) continue;
      batch.delete(doc.ref);
      removed += 1;
    }
    if (removed) await batch.commit();
    if (page.docs.length < batchSize) return;
    if (removed < page.docs.length) cursor = page.docs[page.docs.length - 1];
  }
}

async function deletePersonalData(db: Firestore, uid: string): Promise<void> {
  const owned = (collection: string, field = 'userId') =>
    db.collection(collection).where(field, '==', uid);
  const personal = (doc: QueryDocumentSnapshot) => !doc.get('workspaceId');
  const messages = db.collection('conversation_messages');
  const conversations = db.collection('conversations');
  const memories = db.collection('agent_memories');

  async function deleteThreads(query: Query, isEligible: (doc: QueryDocumentSnapshot) => boolean) {
    await deleteMatching(db, query, {
      shouldDelete: async (doc) => {
        if (!isEligible(doc)) return false;
        await deleteMatching(db, messages.where('conversationId', '==', doc.id));
        await deleteMatching(db, memories.where('conversationId', '==', doc.id));
        return true;
      },
    });
  }

  // Personal and private data is erased. Shared workspace artifacts stay with the workspace.
  await deleteMatching(db, owned('projects', 'createdBy'), {
    shouldDelete: async (doc) => {
      if (doc.get('visibility') !== 'private') return false;
      const belongsToProject = (child: QueryDocumentSnapshot) =>
        child.get('workspaceId') === doc.get('workspaceId');
      await deleteThreads(conversations.where('projectId', '==', doc.id), belongsToProject);
      await deleteMatching(db, memories.where('projectId', '==', doc.id), {
        shouldDelete: belongsToProject,
      });
      return true;
    },
  });
  await deleteThreads(owned('conversations'), personal);
  await deleteMatching(db, owned('conversation_messages'), {
    shouldDelete: async (doc) => {
      const id = doc.get('conversationId');
      if (typeof id !== 'string' || !id || id.includes('/')) return true;
      return !(await conversations.doc(id).get()).exists;
    },
  });
  for (const collection of ['agent_memories', 'agent_configs', 'workflow_defs', 'workflow_runs']) {
    await deleteMatching(db, owned(collection, 'ownerUid'), { shouldDelete: personal });
  }

  // Keep the parent visible for a retry until all nested KB metadata and dependants are removed.
  const ownedKnowledge = owned('rag_workspaces');
  let cursor: QueryDocumentSnapshot | undefined;
  while (true) {
    const page = await (cursor ? ownedKnowledge.startAfter(cursor) : ownedKnowledge)
      .limit(50)
      .get();
    if (page.empty) break;
    for (const kb of page.docs) {
      if (!kb.get('enterpriseWorkspaceId')) {
        await deleteRagWorkspace(uid, kb.id, false, false, db, true);
      }
    }
    if (page.docs.length < 50) break;
    cursor = page.docs[page.docs.length - 1];
  }
  for (const collection of ['rag_chunks', 'rag_widgets', 'rag_leads', 'rag_eval_cases']) {
    await deleteMatching(db, owned(collection), {
      batchSize: 400,
      shouldDelete: async (doc) => {
        const id = doc.get('workspaceId');
        if (typeof id !== 'string' || !id || id.includes('/')) return true;
        return !(await db.collection('rag_workspaces').doc(id).get()).exists;
      },
    });
  }
  for (const collection of ['saved_previews', 'usage_events', 'tool_runs', 'workspace_members']) {
    await deleteMatching(db, owned(collection));
  }
}

export async function deleteAccount(db: Firestore, auth: Auth, uid: string): Promise<void> {
  const profile = db.collection('users').doc(uid);
  const deletion = accountDeletionRef(db, uid);
  const usersCol = db.collection('users');

  // Atomically enforce last-admin protection and mark deletionPending inside one transaction
  // so concurrent admin deletions cannot leave zero active administrators.
  await db.runTransaction(async (transaction) => {
    const [profileSnapshot, deletionSnapshot] = await transaction.getAll(profile, deletion);
    const [ownedWorkspaces, ownedOrgs, memberships] = await Promise.all([
      transaction.get(db.collection('workspaces').where('ownerUid', '==', uid).limit(1)),
      transaction.get(db.collection('orgs').where('ownerUid', '==', uid).limit(1)),
      transaction.get(db.collection('workspace_members').where('userId', '==', uid)),
    ]);
    if (
      !ownedWorkspaces.empty ||
      !ownedOrgs.empty ||
      memberships.docs.some((member) => member.get('role') === 'owner')
    ) {
      throw new AccountOwnsWorkspaceError();
    }

    const isAdmin =
      profileSnapshot.exists &&
      typeof profileSnapshot.get === 'function' &&
      profileSnapshot.get('role') === 'admin';
    if (isAdmin && typeof usersCol.where === 'function' && typeof transaction.get === 'function') {
      const activeAdminsQuery = usersCol
        .where('role', '==', 'admin')
        .where('disabled', '==', false);
      const adminsSnap = await transaction.get(activeAdminsQuery);
      const otherActiveAdmins = adminsSnap.docs.filter(
        (doc) => doc.id !== uid && doc.get('deletionPending') !== true
      );
      if (otherActiveAdmins.length === 0) {
        throw new LastAdminDeletionError();
      }
    }
    if (profileSnapshot.exists) transaction.update(profile, { deletionPending: true });
    if (!deletionSnapshot.exists) {
      transaction.create(deletion, { createdAt: FieldValue.serverTimestamp() });
    }
  });

  await deletePersonalData(db, uid);

  // The durable marker blocks application access while a fresh Firebase identity can retry.
  // Firebase Auth is deleted last so failed cleanup remains retryable.
  await profile.delete();
  try {
    await auth.deleteUser(uid);
  } catch (error) {
    if (!(error instanceof Error && 'code' in error && error.code === 'auth/user-not-found')) {
      throw error;
    }
  }
}
