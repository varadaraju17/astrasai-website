import { createHash } from 'node:crypto';
import { FieldValue, type Firestore } from 'firebase-admin/firestore';
import type { Auth } from 'firebase-admin/auth';

const LEGACY_COLLECTIONS: Array<{ name: string; batchSize: number }> = [
  { name: 'saved_previews', batchSize: 100 },
  { name: 'usage_events', batchSize: 100 },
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

export async function deleteAccount(db: Firestore, auth: Auth, uid: string): Promise<void> {
  const profile = db.collection('users').doc(uid);
  const deletion = accountDeletionRef(db, uid);

  // Prevent deleting the last active administrator account.
  const usersCol = db.collection('users');
  if (typeof usersCol.where === 'function') {
    const currentProfile = await profile.get();
    if (currentProfile.exists && currentProfile.get('role') === 'admin') {
      const adminsSnap = await usersCol.where('role', '==', 'admin').limit(5).get();
      const otherActiveAdmins = adminsSnap.docs.filter(
        (doc) =>
          doc.id !== uid && doc.get('disabled') !== true && doc.get('deletionPending') !== true
      );
      if (otherActiveAdmins.length === 0) {
        throw new LastAdminDeletionError();
      }
    }
  }

  // Revoke refresh tokens up front so existing sessions cannot renew during cleanup.
  if (typeof auth.revokeRefreshTokens === 'function') {
    try {
      await auth.revokeRefreshTokens(uid);
    } catch (error) {
      if (!(error instanceof Error && 'code' in error && error.code === 'auth/user-not-found')) {
        throw error;
      }
    }
  }

  // The profile write conflicts with transactions that admit saves or usage events.
  await db.runTransaction(async (transaction) => {
    const [profileSnapshot, deletionSnapshot] = await transaction.getAll(profile, deletion);
    if (profileSnapshot.exists) transaction.update(profile, { deletionPending: true });
    if (!deletionSnapshot.exists) {
      transaction.create(deletion, { createdAt: FieldValue.serverTimestamp() });
    }
  });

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
