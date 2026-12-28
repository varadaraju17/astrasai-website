import { createHash } from 'node:crypto';
import { FieldValue, type Firestore } from 'firebase-admin/firestore';
import type { Auth } from 'firebase-admin/auth';

const LEGACY_COLLECTIONS: Array<{ name: string; batchSize: number }> = [
  { name: 'saved_previews', batchSize: 100 },
  { name: 'usage_events', batchSize: 100 },
  { name: 'workspace_members', batchSize: 400 },
  { name: 'rag_workspaces', batchSize: 400 },
  { name: 'rag_chunks', batchSize: 400 },
  { name: 'rag_widgets', batchSize: 400 },
  { name: 'rag_leads', batchSize: 400 },
  { name: 'rag_eval_cases', batchSize: 400 },
  { name: 'tool_runs', batchSize: 400 },
];

export class LastAdminDeletionError extends Error {
  constructor() {
    super('Cannot delete the last administrator account.');
    this.name = 'LastAdminDeletionError';
  }
}

export function accountDeletionRef(db: Firestore, uid: string) {
  const id = createHash('sha256').update(uid).digest('hex');
  return db.collection('account_deletions').doc(id);
}

async function deleteByField(
  db: Firestore,
  collectionName: string,
  field: string,
  value: string,
  batchSize: number,
  collectDocIds?: Set<string>
): Promise<void> {
  const owned = db.collection(collectionName).where(field, '==', value).limit(batchSize);
  while (true) {
    const snapshot = await owned.get();
    if (snapshot.empty) break;
    const batch = db.batch();
    for (const document of snapshot.docs) {
      if (collectDocIds && typeof document.id === 'string') collectDocIds.add(document.id);
      batch.delete(document.ref);
    }
    await batch.commit();
  }
}

async function pseudonymizeAuditEmails(db: Firestore, uid: string): Promise<void> {
  const col = db.collection('workspace_audit_logs');
  if (typeof col.where !== 'function') return;
  const hashPrefix = createHash('sha256').update(uid).digest('hex').slice(0, 12);
  const redactedEmail = `deleted-${hashPrefix}@redacted.invalid`;
  let lastDoc: FirebaseFirestore.QueryDocumentSnapshot | undefined;
  try {
    for (let page = 0; page < 5; page++) {
      let query = col.where('actorUid', '==', uid).limit(200);
      if (lastDoc && typeof query.startAfter === 'function') {
        query = query.startAfter(lastDoc);
      }
      const snap = await query.get();
      if (snap.empty) break;
      const batch = db.batch();
      let pending = 0;
      for (const doc of snap.docs) {
        if (typeof doc.get === 'function' && doc.get('actorEmail') !== redactedEmail) {
          batch.update(doc.ref, { actorEmail: redactedEmail });
          pending += 1;
        }
      }
      if (pending > 0) await batch.commit();
      if (snap.docs.length < 200) break;
      lastDoc = snap.docs[snap.docs.length - 1];
    }
  } catch {
    // Best-effort pseudonymization; do not block account deletion completion.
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

  // Revoke refresh tokens so existing sessions cannot renew during cleanup.
  if (typeof auth.revokeRefreshTokens === 'function') {
    try {
      await auth.revokeRefreshTokens(uid);
    } catch (error) {
      if (!(error instanceof Error && 'code' in error && error.code === 'auth/user-not-found')) {
        throw error;
      }
    }
  }

  const workspaceIds = new Set<string>();
  for (const { name, batchSize } of LEGACY_COLLECTIONS) {
    await deleteByField(
      db,
      name,
      'userId',
      uid,
      batchSize,
      name === 'rag_workspaces' ? workspaceIds : undefined
    );
  }
  // Clean up any legacy rag_chunks linked solely by workspaceId.
  for (const workspaceId of Array.from(workspaceIds)) {
    await deleteByField(db, 'rag_chunks', 'workspaceId', workspaceId, 400);
  }
  await pseudonymizeAuditEmails(db, uid);

  // Firebase Auth is the final step so a failed cleanup remains retryable.
  await profile.delete();
  try {
    await auth.deleteUser(uid);
  } catch (error) {
    if (!(error instanceof Error && 'code' in error && error.code === 'auth/user-not-found')) {
      throw error;
    }
  }
}
