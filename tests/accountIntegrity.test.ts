import type { Auth } from 'firebase-admin/auth';
import type { Firestore } from 'firebase-admin/firestore';
import { describe, expect, it, vi } from 'vitest';
import { deleteAccount } from '@/lib/account/deletion';
import { saveOwnedPreview } from '@/lib/account/previews';
import { recordUserUsage } from '@/lib/account/usage';

describe('saved preview admission', () => {
  function previewDatabase(initialCount: number, active = true) {
    let count = initialCount;
    let id = 0;
    let tail = Promise.resolve();
    const profileRef = { kind: 'profile' };
    const countQuery = { kind: 'count' };
    const transaction = {
      get: vi.fn(async (ref) =>
        ref === profileRef
          ? { exists: true, get: (key: string) => key === 'deletionPending' && !active }
          : { data: () => ({ count }) }
      ),
      update: vi.fn(),
      create: vi.fn(() => count++),
    };
    const db = {
      collection: (name: string) =>
        name === 'users'
          ? { doc: () => profileRef }
          : { doc: () => ({ id: `preview-${++id}` }), where: () => ({ count: () => countQuery }) },
      runTransaction<T>(work: (value: typeof transaction) => Promise<T>) {
        const result = tail.then(() => work(transaction));
        tail = result.then(() => undefined);
        return result;
      },
    };

    return { db: db as unknown as Firestore, transaction, profileRef, countQuery };
  }

  it('checks legacy saved previews inside the same transaction that reserves the final slot', async () => {
    const { db, transaction, profileRef, countQuery } = previewDatabase(2);
    const outcomes = await Promise.all([
      saveOwnedPreview(db, 'user-1', 3, { title: 'First' }),
      saveOwnedPreview(db, 'user-1', 3, { title: 'Second' }),
    ]);

    expect(outcomes).toEqual([{ status: 'saved', id: 'preview-1' }, { status: 'limited' }]);
    expect(transaction.get).toHaveBeenCalledWith(countQuery);
    expect(transaction.update).toHaveBeenCalledExactlyOnceWith(profileRef, expect.anything());
    expect(transaction.create).toHaveBeenCalledExactlyOnceWith(
      { id: 'preview-1' },
      expect.objectContaining({ userId: 'user-1', title: 'First' })
    );
  });

  it('skips new previews and usage writes while deletion is pending', async () => {
    const { db, transaction } = previewDatabase(0, false);
    await expect(saveOwnedPreview(db, 'user-1', 3, {})).resolves.toEqual({ status: 'suspended' });
    await recordUserUsage(db, 'user-1', { ok: true });
    expect(transaction.create).not.toHaveBeenCalled();
  });
});

describe('account deletion', () => {
  it('blocks later writes, clears owned records in batches, then deletes Firebase Auth', async () => {
    const order: string[] = [];
    const refs = { saved_previews: { kind: 'preview' }, usage_events: { kind: 'event' } };
    const remaining = { saved_previews: 101, usage_events: 1 };
    const profile = { delete: vi.fn(async () => order.push('profile')) };
    const marker = {};
    let marked = false;
    const mark = vi.fn(() => {
      marked = true;
      order.push('marker');
    });
    const db = {
      collection: (name: keyof typeof remaining | 'users' | 'account_deletions') => {
        if (name === 'users') return { doc: () => profile };
        if (name === 'account_deletions') return { doc: () => marker };
        return {
          where: () => ({
            limit: (size: number) => ({
              get: async () => {
                const docs = Array.from({ length: Math.min(size, remaining[name]) }, () => ({
                  ref: refs[name],
                }));
                return { empty: docs.length === 0, docs };
              },
            }),
          }),
        };
      },
      runTransaction: (work: (transaction: unknown) => Promise<void>) =>
        work({
          getAll: async () => [{ exists: true }, { exists: marked }],
          get: async () => ({ empty: true, docs: [] }),
          update: () => order.push('blocked'),
          create: mark,
        }),
      batch: () => {
        const removals: Array<{ kind: string }> = [];
        return {
          delete: (ref: { kind: string }) => removals.push(ref),
          commit: async () => {
            for (const ref of removals) {
              remaining[ref === refs.saved_previews ? 'saved_previews' : 'usage_events']--;
            }
            order.push(`batch:${removals.length}`);
          },
        };
      },
    } as unknown as Firestore;
    const deleteUser = vi
      .fn()
      .mockRejectedValueOnce(new Error('temporary Firebase failure'))
      .mockImplementationOnce(async () => order.push('auth'));
    const auth = { deleteUser } as unknown as Auth;

    await expect(deleteAccount(db, auth, 'user-1')).rejects.toThrow('temporary Firebase failure');
    expect(order).toEqual(['blocked', 'marker', 'batch:100', 'batch:1', 'batch:1', 'profile']);
    expect(remaining).toEqual({ saved_previews: 0, usage_events: 0 });
    await expect(deleteAccount(db, auth, 'user-1')).resolves.toBeUndefined();
    expect(mark).toHaveBeenCalledTimes(1);
    expect(deleteUser).toHaveBeenCalledTimes(2);
    expect(order.slice(-2)).toEqual(['profile', 'auth']);
  });
});
