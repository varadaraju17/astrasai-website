import { createHash } from 'node:crypto';
import { FieldValue, type Firestore } from 'firebase-admin/firestore';
import type { Auth } from 'firebase-admin/auth';

export function accountDeletionRef(db: Firestore, uid: string) {
  const id = createHash('sha256').update(uid).digest('hex');
  return db.collection('account_deletions').doc(id);
}

export async function deleteAccount(db: Firestore, auth: Auth, uid: string): Promise<void> {
  const profile = db.collection('users').doc(uid);
  const deletion = accountDeletionRef(db, uid);

  // The profile write conflicts with transactions that admit saves or usage events.
  await db.runTransaction(async (transaction) => {
    const [profileSnapshot, deletionSnapshot] = await transaction.getAll(profile, deletion);
    if (profileSnapshot.exists) transaction.update(profile, { deletionPending: true });
    if (!deletionSnapshot.exists) {
      transaction.create(deletion, { createdAt: FieldValue.serverTimestamp() });
    }
  });

  for (const name of ['saved_previews', 'usage_events']) {
    const owned = db.collection(name).where('userId', '==', uid).limit(100);
    while (true) {
      const snapshot = await owned.get();
      if (snapshot.empty) break;
      const batch = db.batch();
      for (const document of snapshot.docs) batch.delete(document.ref);
      await batch.commit();
    }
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
