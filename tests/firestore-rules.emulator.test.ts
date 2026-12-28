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
      // Phase 1 enterprise collections (strictly Admin SDK only)
      setDoc(doc(fixture, 'orgs', 'org-alice'), { ownerUid: 'astras-alice', name: 'Alice Org' }),
      setDoc(doc(fixture, 'workspaces', 'ws-alice'), {
        ownerUid: 'astras-alice',
        orgId: 'org-alice',
      }),
      setDoc(doc(fixture, 'workspace_members', 'ws-alice__astras-alice'), {
        userId: 'astras-alice',
        workspaceId: 'ws-alice',
        role: 'owner',
      }),
      setDoc(doc(fixture, 'workspace_audit_logs', 'audit-1'), {
        workspaceId: 'ws-alice',
        seq: 1,
      }),
      // Phase 2 RAG & V4 collections (strictly Admin SDK only)
      setDoc(doc(fixture, 'rag_workspaces', 'rag-ws-alice'), {
        userId: 'astras-alice',
        enterpriseWorkspaceId: 'ws-alice',
      }),
      setDoc(doc(fixture, 'rag_chunks', 'chunk-1'), {
        userId: 'astras-alice',
        workspaceId: 'rag-ws-alice',
      }),
      setDoc(doc(fixture, 'rag_widgets', 'widget-1'), {
        userId: 'astras-alice',
        workspaceId: 'rag-ws-alice',
      }),
      setDoc(doc(fixture, 'rag_leads', 'lead-1'), {
        userId: 'astras-alice',
        widgetId: 'widget-1',
      }),
      setDoc(doc(fixture, 'projects', 'proj-alice'), {
        workspaceId: 'ws-alice',
        ownerUid: 'astras-alice',
      }),
      setDoc(doc(fixture, 'conversations', 'conv-alice'), {
        workspaceId: 'ws-alice',
        ownerUid: 'astras-alice',
      }),
      setDoc(doc(fixture, 'conversation_messages', 'msg-alice'), {
        conversationId: 'conv-alice',
        workspaceId: 'ws-alice',
      }),
      setDoc(doc(fixture, 'agent_memories', 'mem-alice'), {
        workspaceId: 'ws-alice',
        ownerUid: 'astras-alice',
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

  // F-12: Phase 1 multi-tenant collections must deny direct client reads and writes for all actors
  it('denies anon, owner, and non-member access to orgs, workspaces, members, and audit logs', async () => {
    const anon = client('astras-p1-anon');
    const alice = client('astras-p1-owner', 'astras-alice');
    const other = client('astras-p1-other', 'astras-other');
    const targets: Array<[string, string]> = [
      ['orgs', 'org-alice'],
      ['workspaces', 'ws-alice'],
      ['workspace_members', 'ws-alice__astras-alice'],
      ['workspace_audit_logs', 'audit-1'],
    ];

    const ops = targets.flatMap(([col, id]) => [
      getDoc(doc(anon, col, id)),
      getDoc(doc(alice, col, id)),
      getDoc(doc(other, col, id)),
      setDoc(doc(alice, col, id), { tampered: true }),
      setDoc(doc(other, col, id), { tampered: true }),
    ]);

    await Promise.all(
      ops.map((op) => expect(op).rejects.toMatchObject({ code: 'permission-denied' }))
    );
  });

  // Phase 2: RAG & V4 collections must deny direct client reads and writes for all actors
  it('denies anon, owner, and non-member access to rag_* and V4 collections', async () => {
    const anon = client('astras-p2-anon');
    const alice = client('astras-p2-owner', 'astras-alice');
    const other = client('astras-p2-other', 'astras-other');
    const targets: Array<[string, string]> = [
      ['rag_workspaces', 'rag-ws-alice'],
      ['rag_chunks', 'chunk-1'],
      ['rag_widgets', 'widget-1'],
      ['rag_leads', 'lead-1'],
      ['projects', 'proj-alice'],
      ['conversations', 'conv-alice'],
      ['conversation_messages', 'msg-alice'],
      ['agent_memories', 'mem-alice'],
    ];

    const ops = targets.flatMap(([col, id]) => [
      getDoc(doc(anon, col, id)),
      getDoc(doc(alice, col, id)),
      getDoc(doc(other, col, id)),
      setDoc(doc(alice, col, id), { tampered: true }),
      setDoc(doc(other, col, id), { tampered: true }),
    ]);

    await Promise.all(
      ops.map((op) => expect(op).rejects.toMatchObject({ code: 'permission-denied' }))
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
