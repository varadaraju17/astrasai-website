import { describe, expect, it, vi } from 'vitest';
import { getSystemSettings, SystemSettingsUnavailable } from '@/lib/system/settings';
import { PATCH } from '@/app/api/admin/settings/route';

const firestore = vi.hoisted(() => ({ get: vi.fn(), runTransaction: vi.fn(), add: vi.fn() }));
vi.mock('@/lib/firebase/admin', () => ({
  getAdminDb: () => ({
    collection: () => ({ doc: () => ({ get: firestore.get }), add: firestore.add }),
    runTransaction: firestore.runTransaction,
  }),
}));
vi.mock('@/lib/auth/authorize', () => ({
  requireActiveUser: async () => ({ user: { uid: 'fixture-admin', email: 'admin@fixture.test' } }),
}));

describe('authoritative AI settings', () => {
  it('reads updated values from Firestore each time and closes on a subsequent outage', async () => {
    firestore.get
      .mockResolvedValueOnce({
        exists: true,
        data: () => ({ demoEnabled: true, askDailyLimit: 20 }),
      })
      .mockResolvedValueOnce({
        exists: true,
        data: () => ({ demoEnabled: false, askDailyLimit: 15 }),
      })
      .mockRejectedValueOnce(new Error('Firestore unavailable'));
    await expect(getSystemSettings()).resolves.toMatchObject({
      demoEnabled: true,
      askDailyLimit: 20,
    });
    await expect(getSystemSettings()).resolves.toMatchObject({
      demoEnabled: false,
      askDailyLimit: 15,
    });
    await expect(getSystemSettings()).rejects.toBeInstanceOf(SystemSettingsUnavailable);
  });

  it('closes on invalid persisted switches or quotas', async () => {
    firestore.get.mockResolvedValueOnce({
      exists: true,
      data: () => ({ demoEnabled: 'false', askDailyLimit: -1 }),
    });
    await expect(getSystemSettings()).rejects.toBeInstanceOf(SystemSettingsUnavailable);
  });

  it('updates only submitted fields so overlapping settings changes cannot restore defaults', async () => {
    let controls = { askEnabled: true, demoEnabled: true, askDailyLimit: 100, demoDailyLimit: 200 };
    firestore.get.mockImplementation(async () => ({ exists: true, data: () => controls }));
    firestore.runTransaction.mockImplementation(async (callback) =>
      callback({
        get: async () => ({ data: () => ({ role: 'admin', adminGrant: 'explicit' }) }),
        set: (_ref: unknown, fields: Partial<typeof controls>, options: { merge: boolean }) => {
          expect(options.merge).toBe(true);
          controls = { ...controls, ...fields };
        },
      })
    );
    const patch = (body: object) =>
      PATCH(
        new Request('http://localhost:3000/api/admin/settings', {
          method: 'PATCH',
          body: JSON.stringify(body),
        })
      );
    const responses = await Promise.all([
      patch({ askEnabled: false }),
      patch({ demoDailyLimit: 12 }),
    ]);
    expect(responses.map(({ status }) => status)).toEqual([200, 200]);
    expect(controls).toMatchObject({ askEnabled: false, demoDailyLimit: 12, askDailyLimit: 100 });
  });
});
