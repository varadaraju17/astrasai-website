import { deleteApp, initializeApp } from 'firebase/app';
import { connectFirestoreEmulator, doc, getDoc, getFirestore, setDoc } from 'firebase/firestore';
import {
  deleteApp as deleteAdminApp,
  initializeApp as initializeAdminApp,
} from 'firebase-admin/app';
import { getFirestore as getAdminFirestore } from 'firebase-admin/firestore';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { saveOwnedPreview } from '@/lib/account/previews';

const projectId = 'demo-astras-v21';
const emulator = /^127\.0\.0\.1:(\d+)$/.exec(process.env.FIRESTORE_EMULATOR_HOST ?? '');

describe.skipIf(!emulator)('Firestore client rules', () => {
  const apps: ReturnType<typeof initializeApp>[] = [];
  const port = Number(emulator?.[1]);

  function client(name: string, token?: string) {
    const app = initializeApp({ projectId }, name);
    apps.push(app);
    const db = getFirestore(app);
    connectFirestoreEmulator(db, '127.0.0.1', port, {
      mockUserToken: token === 'owner' ? token : token ? { sub: token, user_id: token } : undefined,
    });
    return db;
  }

  beforeAll(async () => {
    const fixture = client('astras-fixture', 'owner');
    await Promise.all([
      setDoc(doc(fixture, 'users', 'astras-alice'), { role: 'user' }),
      setDoc(doc(fixture, 'users', 'astras-suspended'), { disabled: true }),
      setDoc(doc(fixture, 'saved_previews', 'astras-preview'), { userId: 'astras-alice' }),
      setDoc(doc(fixture, 'saved_previews', 'astras-suspended-preview'), {
        userId: 'astras-suspended',
      }),
    ]);
  });

  afterAll(async () => Promise.all(apps.map((app) => deleteApp(app))));

  it('allows active owners to read their profile and preview and denies client writes', async () => {
    const db = client('astras-alice-client', 'astras-alice');
    expect((await getDoc(doc(db, 'users', 'astras-alice'))).exists()).toBe(true);
    expect((await getDoc(doc(db, 'saved_previews', 'astras-preview'))).exists()).toBe(true);
    await expect(setDoc(doc(db, 'users', 'astras-alice'), { role: 'admin' })).rejects.toMatchObject(
      {
        code: 'permission-denied',
      }
    );
  });

  it('denies anonymous, non-owner, suspended, and internal-record reads', async () => {
    const anon = client('astras-anonymous');
    const other = client('astras-other', 'astras-other');
    const suspended = client('astras-suspended-client', 'astras-suspended');
    const crossAccountReads = [
      getDoc(doc(anon, 'users', 'astras-alice')),
      getDoc(doc(other, 'saved_previews', 'astras-preview')),
      getDoc(doc(suspended, 'saved_previews', 'astras-suspended-preview')),
      getDoc(doc(other, 'account_deletions', 'astras-marker')),
    ];
    await Promise.all(
      crossAccountReads.map((read) =>
        expect(read).rejects.toMatchObject({ code: 'permission-denied' })
      )
    );
  });

  it('admits at most the remaining preview capacity across concurrent transactions', async () => {
    const app = initializeAdminApp({ projectId }, 'astras-concurrency-emulator');
    const db = getAdminFirestore(app);
    try {
      const userId = 'astras-concurrency-user';
      await db.collection('users').doc(userId).set({ role: 'user' });
      const previews = db.collection('saved_previews');
      await previews.doc('astras-legacy-preview').set({ userId });
      const attempts = await Promise.all(
        Array.from({ length: 4 }, () => saveOwnedPreview(db, userId, 3, { businessName: 'Test' }))
      );
      expect(attempts.filter(({ status }) => status === 'saved')).toHaveLength(2);
      expect((await previews.where('userId', '==', userId).count().get()).data().count).toBe(3);
    } finally {
      await db.terminate();
      await deleteAdminApp(app);
    }
  }, 15000);
});
