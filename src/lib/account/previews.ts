import { FieldValue, type DocumentData, type Firestore } from 'firebase-admin/firestore';
import { resolveTier, TIER_QUOTAS } from '@/data/quotas';
import { resolveAccountRole } from '@/lib/auth/adminRole';

export async function saveOwnedPreview(
  db: Firestore,
  uid: string,
  limit: number,
  data: DocumentData,
  verifiedAdminEmail: string | null = null
): Promise<{ status: 'saved'; id: string } | { status: 'limited' } | { status: 'suspended' }> {
  const profile = db.collection('users').doc(uid);
  const previews = db.collection('saved_previews');
  const preview = previews.doc();

  return db.runTransaction(async (transaction) => {
    const user = await transaction.get(profile);
    if (!user.exists || user.get('disabled') === true || user.get('deletionPending') === true) {
      return { status: 'suspended' };
    }

    const role = resolveAccountRole(
      { role: user.get('role'), adminGrant: user.get('adminGrant') },
      verifiedAdminEmail
    );
    const plan = user.get('plan') === 'pro' ? 'pro' : 'free';
    const currentLimit = Math.min(limit, TIER_QUOTAS[resolveTier(role, plan)].savedPreviewsMax);
    const count = await transaction.get(previews.where('userId', '==', uid).count());
    if (count.data().count >= currentLimit) return { status: 'limited' };

    // Each admission writes the same profile document, including for legacy previews.
    transaction.update(profile, { savedPreviewsRevision: FieldValue.increment(1) });
    transaction.create(preview, { ...data, userId: uid, createdAt: FieldValue.serverTimestamp() });
    return { status: 'saved', id: preview.id };
  });
}
