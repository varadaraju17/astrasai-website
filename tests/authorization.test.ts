import type { DecodedIdToken } from 'firebase-admin/auth';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { requireActiveUser } from '@/lib/auth/authorize';
import { ensureUserProfile, getOptionalAuthUser } from '@/lib/auth/session';
import { isAllowedOrigin } from '@/lib/security/http';

const admin = vi.hoisted(() => ({ getAdminAuth: vi.fn(), getAdminDb: vi.fn() }));
vi.mock('@/lib/firebase/admin', () => admin);

const token = {
  uid: 'test-user',
  email: 'admin@example.test',
  email_verified: true,
} as DecodedIdToken;

function profileDatabase(data?: Record<string, unknown>, deletionPending = false) {
  const snapshot = { exists: Boolean(data), data: () => data };
  const update = vi.fn(async () => undefined);
  const create = vi.fn();
  const db = {
    collection: (name: string) => ({
      doc: () => (name === 'users' ? { get: async () => snapshot, update } : {}),
    }),
    runTransaction: async (callback: (transaction: unknown) => unknown) =>
      callback({
        getAll: async () => [snapshot, { exists: deletionPending }],
        create,
      }),
  };
  admin.getAdminDb.mockReturnValue(db);
  return { update, create };
}

describe('account and admin authorization', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv('ADMIN_EMAILS', token.email);
  });

  afterEach(() => vi.unstubAllEnvs());

  it('requires verified identity to bootstrap and persist an administrator', async () => {
    const { create } = profileDatabase();
    await expect(ensureUserProfile({ ...token, email_verified: false })).resolves.toMatchObject({
      role: 'user',
    });
    expect(create).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ role: 'user' })
    );
    await expect(ensureUserProfile(token)).resolves.toMatchObject({ role: 'admin' });
    expect(create).toHaveBeenLastCalledWith(
      expect.anything(),
      expect.objectContaining({ role: 'admin' })
    );
  });

  it('enforces verification and suspension for existing administrators', async () => {
    const { update } = profileDatabase({ role: 'admin', disabled: true });
    const verifySessionCookie = vi.fn().mockResolvedValue(token);
    admin.getAdminAuth.mockReturnValue({ verifySessionCookie });
    const req = new Request('https://astrasai.in/api/admin/settings', {
      headers: { Cookie: '__astras_session=example' },
    });

    const suspended = await requireActiveUser(req, 'admin');
    expect(suspended.response?.status).toBe(403);
    expect(verifySessionCookie).toHaveBeenCalledWith('example', true);
    expect(update).not.toHaveBeenCalled();

    profileDatabase({ role: 'admin', disabled: false });
    verifySessionCookie.mockResolvedValue({ ...token, email_verified: false });
    expect((await requireActiveUser(req, 'admin')).response?.status).toBe(403);
    verifySessionCookie.mockResolvedValue(token);
    expect((await requireActiveUser(req, 'admin')).user?.role).toBe('admin');
  });

  it('leaves a deleted profile removed on later or in-flight authentication', async () => {
    const { create } = profileDatabase(undefined, true);
    await expect(ensureUserProfile(token)).resolves.toMatchObject({ disabled: true, role: 'user' });
    expect(create).not.toHaveBeenCalled();
  });

  it('reconciles bootstrap removal without treating legacy roles as explicit grants', async () => {
    profileDatabase({ role: 'admin', adminGrant: 'bootstrap' });
    expect((await ensureUserProfile(token)).role).toBe('admin');
    vi.stubEnv('ADMIN_EMAILS', '');
    expect((await ensureUserProfile(token)).role).toBe('user');
    profileDatabase({ role: 'admin' });
    expect((await ensureUserProfile(token)).role).toBe('user');
    profileDatabase({ role: 'admin', adminGrant: 'explicit' });
    expect((await ensureUserProfile(token)).role).toBe('admin');
  });

  it('blocks a demoted allowlisted administrator on an existing verified session', async () => {
    profileDatabase({ role: 'user', adminGrant: 'revoked' });
    admin.getAdminAuth.mockReturnValue({ verifySessionCookie: vi.fn().mockResolvedValue(token) });
    const req = new Request('https://astrasai.in/api/admin/settings', {
      headers: { Cookie: '__astras_session=existing' },
    });
    expect((await requireActiveUser(req, 'admin')).response?.status).toBe(403);
  });

  it('rejects revoked tokens and treats malformed cookies as unauthenticated', async () => {
    const verifySessionCookie = vi.fn();
    const verifyIdToken = vi.fn().mockRejectedValue(new Error('revoked'));
    admin.getAdminAuth.mockReturnValue({ verifyIdToken, verifySessionCookie });
    const url = 'https://astrasai.in/api/admin/settings';
    const revoked = new Request(url, { headers: { Authorization: 'Bearer revoked' } });
    await expect(getOptionalAuthUser(revoked)).resolves.toBeNull();
    expect(verifyIdToken).toHaveBeenCalledWith('revoked', true);
    const malformed = new Request(url, { headers: { Cookie: '__astras_session=%AA' } });
    await expect(getOptionalAuthUser(malformed)).resolves.toBeNull();
    expect(verifySessionCookie).not.toHaveBeenCalled();
  });

  it('allows the same-origin browser and non-browser callers without Origin', () => {
    const url = 'https://astrasai.in/api/account';
    expect(isAllowedOrigin(new Request(url))).toBe(true);
    expect(
      isAllowedOrigin(new Request(url, { headers: { 'Sec-Fetch-Site': 'same-origin' } }))
    ).toBe(true);
    expect(isAllowedOrigin(new Request(url, { headers: { 'Sec-Fetch-Site': 'cross-site' } }))).toBe(
      false
    );
  });
});
