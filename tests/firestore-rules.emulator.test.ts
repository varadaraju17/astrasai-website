import { deleteApp, initializeApp } from 'firebase/app';
import { connectFirestoreEmulator, doc, getDoc, getFirestore, setDoc } from 'firebase/firestore';
import {
  deleteApp as deleteAdminApp,
  initializeApp as initializeAdminApp,
} from 'firebase-admin/app';
import { getFirestore as getAdminFirestore } from 'firebase-admin/firestore';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Auth } from 'firebase-admin/auth';
import { AccountOwnsWorkspaceError, deleteAccount } from '@/lib/account/deletion';
import { accountDeletionRef } from '@/lib/account/deletionMarker';
import { saveOwnedPreview } from '@/lib/account/previews';
import {
  deleteRagWorkspace,
  syncChunksToFirestoreVectors,
  WorkspaceNotFoundError,
} from '@/lib/agent/rag/firestoreVectorStore';
import { EMBEDDING_DIM } from '@/lib/agent/rag/vectorStore';
import { appendWorkspaceAuditLog } from '@/lib/workspace/auditLog';
import { createWorkspaceWithOrg, listWorkspaceAuditEntries } from '@/lib/workspace/store';
import * as firebaseAdmin from '@/lib/firebase/admin';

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

  it('keeps concurrent vector sync versions consistent and denies client metadata access', async () => {
    const app = initializeAdminApp({ projectId }, 'astras-vector-sync-emulator');
    const db = getAdminFirestore(app);
    const adminDb = vi.spyOn(firebaseAdmin, 'getAdminDb').mockReturnValue(db);
    const workspaceId = 'rag-concurrent-sync';
    const workspace = db.collection('rag_workspaces').doc(workspaceId);
    const vector = Array.from({ length: EMBEDDING_DIM }, (_, index) => (index === 0 ? 1 : 0));

    try {
      await workspace.set({ userId: 'astras-alice' });
      const results = await Promise.all(
        ['First policy', 'Second policy'].map((text) =>
          syncChunksToFirestoreVectors({
            userId: 'astras-alice',
            workspaceId,
            docCount: 1,
            docKey: 'policy',
            versionContent: text,
            chunks: [{ id: 1, heading: '', label: 'Fixture', text, aclTag: 'internal', vector }],
          })
        )
      );
      expect(results.map(({ versionInfo }) => versionInfo.record.version).sort()).toEqual([1, 2]);
      const current = results.find(({ versionInfo }) => versionInfo.record.version === 2);
      expect((await workspace.get()).data()?.activeVersion).toBe(current?.syncVersion);
      const chunks = await db
        .collection('rag_chunks')
        .where('workspaceId', '==', workspaceId)
        .get();
      expect(chunks.docs.map((snapshot) => snapshot.data().syncVersion)).toEqual([
        current?.syncVersion,
      ]);

      const metadata = (await workspace.collection('document_versions').get()).docs;
      expect(metadata).toHaveLength(1);
      expect(metadata[0].data().version).toBe(2);

      const alice = client('astras-vector-sync-owner', 'astras-alice');
      const versionRef = doc(
        alice,
        'rag_workspaces',
        workspaceId,
        'document_versions',
        metadata[0].id
      );
      await expect(getDoc(versionRef)).rejects.toMatchObject({ code: 'permission-denied' });
      await expect(setDoc(versionRef, { version: 99 })).rejects.toMatchObject({
        code: 'permission-denied',
      });
    } finally {
      adminDb.mockRestore();
      await db.terminate();
      await deleteAdminApp(app);
    }
  }, 20000);

  it('rechecks editor membership when publishing a linked knowledge base', async () => {
    const app = initializeAdminApp({ projectId }, 'astras-vector-membership-emulator');
    const db = getAdminFirestore(app);
    const adminDb = vi.spyOn(firebaseAdmin, 'getAdminDb').mockReturnValue(db);
    const workspace = db.collection('workspaces').doc('rag-sync-team');
    const member = db.collection('workspace_members').doc('rag-sync-team__former-editor');
    const kb = db.collection('rag_workspaces').doc('rag-sync-team-kb');
    const vector = Array.from({ length: EMBEDDING_DIM }, (_, index) => (index === 0 ? 1 : 0));
    try {
      await workspace.set({ name: 'Fixture team' });
      await member.set({ role: 'editor' });
      await kb.set({ userId: 'astras-alice', enterpriseWorkspaceId: workspace.id });
      const request = {
        workspaceId: kb.id,
        userId: 'former-editor',
        allowLinkedWorkspaceMember: true,
        docCount: 1,
        docKey: 'policy',
        versionContent: 'Fixture policy',
        chunks: [
          {
            id: 1,
            label: 'Fixture',
            heading: '',
            text: 'Fixture policy',
            aclTag: 'internal' as const,
            vector,
          },
        ],
      };
      const initial = await syncChunksToFirestoreVectors(request);
      await member.delete();
      await expect(syncChunksToFirestoreVectors(request)).rejects.toThrow(WorkspaceNotFoundError);
      expect((await kb.get()).data()?.activeVersion).toBe(initial.syncVersion);
    } finally {
      adminDb.mockRestore();
      await db.terminate();
      await deleteAdminApp(app);
    }
  }, 15000);

  it('preserves workspace ownership and does not mark a blocked deletion', async () => {
    const app = initializeAdminApp({ projectId }, 'astras-owner-deletion-emulator');
    const db = getAdminFirestore(app);
    const adminDb = vi.spyOn(firebaseAdmin, 'getAdminDb').mockReturnValue(db);
    const ownerUid = 'account-deletion-owner-fixture';
    const deleteUser = vi.fn();
    try {
      const { workspace } = await createWorkspaceWithOrg({
        ownerUid,
        ownerEmail: 'owner@example.invalid',
        name: 'Protected ownership fixture',
      });
      await expect(
        deleteAccount(db, { deleteUser } as unknown as Auth, ownerUid)
      ).rejects.toBeInstanceOf(AccountOwnsWorkspaceError);
      expect((await accountDeletionRef(db, ownerUid).get()).exists).toBe(false);
      expect(
        (await db.collection('workspace_members').doc(`${workspace.id}__${ownerUid}`).get()).exists
      ).toBe(true);
      expect(deleteUser).not.toHaveBeenCalled();
    } finally {
      adminDb.mockRestore();
      await db.terminate();
      await deleteAdminApp(app);
    }
  }, 15000);

  it('cleans personal and private data while preserving shared records and audit integrity', async () => {
    const app = initializeAdminApp({ projectId }, 'astras-lifecycle-deletion-emulator');
    const db = getAdminFirestore(app);
    const adminDb = vi.spyOn(firebaseAdmin, 'getAdminDb').mockReturnValue(db);
    const uid = 'account-deletion-member-fixture';
    const email = 'former-member@example.invalid';
    const deleteUser = vi.fn(async () => {});
    try {
      const { workspace } = await createWorkspaceWithOrg({
        ownerUid: 'different-workspace-owner-fixture',
        ownerEmail: 'workspace-owner@example.invalid',
        name: 'Shared lifecycle fixture',
      });
      const entries = [
        ['users', uid, { role: 'user' }],
        ['workspace_members', `${workspace.id}__${uid}`, { userId: uid, role: 'editor' }],
        [
          'projects',
          'fixture-private-project',
          { createdBy: uid, workspaceId: workspace.id, visibility: 'private' },
        ],
        [
          'projects',
          'fixture-shared-project',
          { createdBy: uid, workspaceId: workspace.id, visibility: 'workspace' },
        ],
        ['conversations', 'fixture-personal-conv', { userId: uid }],
        [
          'conversations',
          'fixture-private-conv',
          { userId: uid, workspaceId: workspace.id, projectId: 'fixture-private-project' },
        ],
        [
          'conversations',
          'fixture-shared-conv',
          { userId: uid, workspaceId: workspace.id, projectId: 'fixture-shared-project' },
        ],
        [
          'conversation_messages',
          'fixture-personal-message',
          { conversationId: 'fixture-personal-conv', userId: uid },
        ],
        [
          'conversation_messages',
          'fixture-shared-message',
          { conversationId: 'fixture-shared-conv', userId: uid },
        ],
        ['agent_memories', 'fixture-personal-memory', { ownerUid: uid }],
        ['agent_configs', 'fixture-personal-agent', { ownerUid: uid, workspaceId: null }],
        ['workflow_defs', 'fixture-personal-workflow', { ownerUid: uid }],
        ['workflow_runs', 'fixture-personal-run', { ownerUid: uid }],
        ['rag_workspaces', 'fixture-personal-kb', { userId: uid }],
        [
          'rag_workspaces',
          'fixture-shared-kb',
          { userId: uid, enterpriseWorkspaceId: workspace.id },
        ],
        [
          'rag_chunks',
          'fixture-personal-chunk',
          { userId: uid, workspaceId: 'fixture-personal-kb' },
        ],
        ['rag_chunks', 'fixture-shared-chunk', { userId: uid, workspaceId: 'fixture-shared-kb' }],
      ] as const;
      await Promise.all(
        entries.map(([collection, id, data]) => db.collection(collection).doc(id).set(data))
      );

      const version = db.doc('rag_workspaces/fixture-personal-kb/document_versions/fixture');
      const sharedVersion = db.doc('rag_workspaces/fixture-shared-kb/document_versions/fixture');
      await Promise.all([version.set({ version: 1 }), sharedVersion.set({ version: 1 })]);
      const auditEntry = await appendWorkspaceAuditLog({
        workspaceId: workspace.id,
        orgId: workspace.orgId,
        actorUid: uid,
        actorEmail: email,
        action: 'fixture.edit',
        target: 'fixture',
        details: 'Fixture detail',
      });
      expect(auditEntry).not.toBeNull();

      await deleteAccount(db, { deleteUser } as unknown as Auth, uid);

      const snapshots = await db.getAll(
        ...entries.map(([collection, id]) => db.collection(collection).doc(id))
      );
      expect(snapshots.flatMap((snapshot) => (snapshot.exists ? [snapshot.id] : []))).toEqual([
        'fixture-shared-project',
        'fixture-shared-conv',
        'fixture-shared-message',
        'fixture-shared-kb',
        'fixture-shared-chunk',
      ]);
      expect((await version.get()).exists).toBe(false);
      expect((await sharedVersion.get()).exists).toBe(true);
      expect(deleteUser).toHaveBeenCalledWith(uid);

      const audit = await listWorkspaceAuditEntries(workspace.id);
      expect(audit.integrity.valid).toBe(true);
      expect(audit.entries.find(({ id }) => id === auditEntry?.id)).toMatchObject({
        actorEmail: '',
        details: '',
        hash: auditEntry?.hash,
      });
      expect(
        (await db.collection('workspace_audit_logs').doc(auditEntry!.id).get()).get('actorEmail')
      ).toBe(email);

      await expect(deleteRagWorkspace(uid, 'fixture-shared-kb', false, true, db)).resolves.toBe(
        true
      );
      expect((await sharedVersion.get()).exists).toBe(false);
    } finally {
      adminDb.mockRestore();
      await db.terminate();
      await deleteAdminApp(app);
    }
  }, 25000);
});
