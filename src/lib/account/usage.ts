import { FieldValue, type DocumentData, type Firestore } from 'firebase-admin/firestore';

export async function recordUserUsage(
  db: Firestore,
  uid: string,
  data: DocumentData
): Promise<void> {
  const profile = db.collection('users').doc(uid);
  const event = db.collection('usage_events').doc();

  await db.runTransaction(async (transaction) => {
    const user = await transaction.get(profile);
    if (!user.exists || user.get('disabled') === true || user.get('deletionPending') === true)
      return;
    transaction.create(event, {
      ...data,
      userId: uid,
      ...(data.createdAt === undefined ? { createdAt: FieldValue.serverTimestamp() } : {}),
    });
  });
}
