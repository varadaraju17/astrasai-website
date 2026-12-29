import { createHash } from 'node:crypto';
import type { Firestore } from 'firebase-admin/firestore';

export function accountDeletionRef(db: Firestore, uid: string) {
  const id = createHash('sha256').update(uid).digest('hex');
  return db.collection('account_deletions').doc(id);
}
