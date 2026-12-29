import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  verifyIdToken: vi.fn(),
  verifySessionCookie: vi.fn(),
  deleteAccount: vi.fn(),
}));

vi.mock('@/lib/firebase/admin', () => ({
  getAdminDb: () => ({}),
  getAdminAuth: () => ({
    verifyIdToken: mocks.verifyIdToken,
    verifySessionCookie: mocks.verifySessionCookie,
  }),
}));
vi.mock('@/lib/security/rateLimit', () => ({
  checkRateLimit: async () => ({ ok: true }),
}));
vi.mock('@/lib/account/deletion', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/lib/account/deletion')>();
  return { ...original, deleteAccount: mocks.deleteAccount };
});

import { DELETE } from '@/app/api/account/route';
import { AccountOwnsWorkspaceError } from '@/lib/account/deletion';
import { SESSION_COOKIE_NAME } from '@/lib/auth/session';

function request(headers: Record<string, string>) {
  return DELETE(
    new Request('http://localhost:3000/api/account', {
      method: 'DELETE',
      headers: { Origin: 'http://localhost:3000', ...headers },
    })
  );
}

describe('account deletion identity and retry contract', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.verifyIdToken.mockResolvedValue({
      uid: 'fixture-user',
      auth_time: Math.floor(Date.now() / 1000),
    });
  });

  it('allows the same freshly verified identity to retry interrupted cleanup', async () => {
    mocks.deleteAccount.mockRejectedValueOnce(new Error('temporary fixture failure'));
    const headers = { Authorization: 'Bearer fixture-token' };

    expect((await request(headers))?.status).toBe(503);
    expect((await request(headers))?.status).toBe(200);
    expect(mocks.verifyIdToken).toHaveBeenCalledWith('fixture-token', true);
    expect(mocks.deleteAccount.mock.calls.map((call) => call[2])).toEqual([
      'fixture-user',
      'fixture-user',
    ]);
  });

  it('rejects an expired reauthentication before attempting a delete', async () => {
    mocks.verifySessionCookie.mockResolvedValue({ uid: 'fixture-user', auth_time: 1 });
    const response = await request({ Cookie: `${SESSION_COOKIE_NAME}=fixture-cookie` });
    expect(response?.status).toBe(401);
    expect(mocks.deleteAccount).not.toHaveBeenCalled();
  });

  it('returns an actionable conflict when the caller still owns a workspace', async () => {
    mocks.deleteAccount.mockRejectedValueOnce(new AccountOwnsWorkspaceError());
    const response = await request({ Authorization: 'Bearer fixture-token' });
    expect(response?.status).toBe(409);
    expect((await response?.json())?.error).toMatch(/workspace/i);
  });
});
