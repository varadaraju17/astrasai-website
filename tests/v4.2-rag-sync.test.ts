import { beforeEach, describe, expect, it, vi } from 'vitest';

const mock = vi.hoisted(() => ({ getAdminDb: vi.fn() }));
vi.mock('@/lib/firebase/admin', () => ({ getAdminDb: mock.getAdminDb }));

import {
  syncChunksToFirestoreVectors,
  WorkspaceNotFoundError,
} from '@/lib/agent/rag/firestoreVectorStore';
import { EMBEDDING_DIM } from '@/lib/agent/rag/vectorStore';

const vector = Array.from({ length: EMBEDDING_DIM }, (_, index) => (index === 0 ? 1 : 0));
const input = {
  userId: 'owner',
  workspaceId: 'kb',
  docCount: 1,
  docKey: 'policy',
  versionContent: 'Fixture policy',
  chunks: [
    {
      id: 1,
      label: 'Policy',
      heading: '',
      text: 'Fixture policy',
      aclTag: 'internal' as const,
      vector,
    },
  ],
};

function fixture(initialOwner = 'owner') {
  type Fields = Record<string, unknown>;
  const records = new Map<string, Fields>([
    ['kb', { userId: initialOwner, activeVersion: 'previous' }],
  ]);
  let chunkId = 0;
  const committed: string[][] = [];
  const deleted: string[] = [];
  const scan = vi.fn(async () => {
    const docs = [
      { ref: 'old-chunk', data: () => ({ syncVersion: 'previous' }) },
      { ref: 'another-publish', data: () => ({ syncVersion: 'another-version' }) },
      { ref: 'current-chunk', data: () => ({ syncVersion: records.get('kb')?.activeVersion }) },
    ];
    return { docs, size: docs.length };
  });
  mock.getAdminDb.mockReturnValue({
    collection: (name: string) =>
      name === 'rag_workspaces'
        ? { doc: () => ({ collection: () => ({ doc: () => 'metadata' }) }) }
        : {
            doc: () => `chunk-${++chunkId}`,
            where: () => ({ select: () => ({ limit: () => ({ get: scan }) }) }),
          },
    runTransaction: async (
      run: (transaction: {
        get: (ref: unknown) => Promise<{ exists: boolean; data: () => Fields | undefined }>;
        set: (ref: string, data: Fields) => void;
        update: (ref: unknown, data: Fields) => void;
      }) => Promise<unknown>
    ) => {
      const updates = new Map<string, Fields>();
      const result = await run({
        get: async (ref) => {
          const value = records.get(ref === 'metadata' ? 'metadata' : 'kb');
          return { exists: Boolean(value), data: () => value };
        },
        set: (ref, data) => updates.set(ref, data),
        update: (_ref, data) => updates.set('kb', { ...records.get('kb'), ...data }),
      });
      for (const [ref, data] of updates) records.set(ref, data);
      committed.push([...updates.keys()]);
      return result;
    },
    batch: () => ({
      delete: (ref: string) => deleted.push(ref),
      commit: async () => {},
    }),
  });
  return { records, committed, deleted, scan };
}

describe('vector sync transactions', () => {
  beforeEach(() => vi.resetAllMocks());

  it('publishes vectors, version metadata, and the active pointer together', async () => {
    const { records, committed, deleted } = fixture();

    const first = await syncChunksToFirestoreVectors(input);
    expect(committed).toEqual([['metadata', 'chunk-1', 'kb']]);
    expect(records.get('kb')?.activeVersion).toBe(first.syncVersion);
    expect(records.get('chunk-1')?.syncVersion).toBe(first.syncVersion);
    expect(first.versionInfo.record.version).toBe(1);
    expect(deleted).toEqual(['old-chunk']);

    const duplicate = await syncChunksToFirestoreVectors(input);
    expect(duplicate.versionInfo.duplicate).toBe(true);
    expect(duplicate.versionInfo.record.version).toBe(1);
    const changed = await syncChunksToFirestoreVectors({
      ...input,
      versionContent: 'Updated policy',
    });
    expect(changed.versionInfo.record).toMatchObject({ version: 2, supersedesVersion: 1 });
  });

  it('keeps the successful publish receipt when old-vector cleanup fails', async () => {
    const { scan, records } = fixture();
    scan.mockRejectedValueOnce(new Error('Fixture cleanup failed'));
    const synced = await syncChunksToFirestoreVectors(input);
    expect(synced).toMatchObject({ syncedCount: 1, deletedOldCount: 0 });
    expect(records.get('kb')?.activeVersion).toBe(synced.syncVersion);
  });

  it('rejects unauthorized sync without publishing vectors or scanning old chunks', async () => {
    const { committed, scan } = fixture('different-owner');
    await expect(syncChunksToFirestoreVectors(input)).rejects.toThrow(WorkspaceNotFoundError);
    expect(committed).toHaveLength(0);
    expect(scan).not.toHaveBeenCalled();
  });
});
