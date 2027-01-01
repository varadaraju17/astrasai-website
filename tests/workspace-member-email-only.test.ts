import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST } from '@/app/api/workspaces/[workspaceId]/members/route';
import { requireActiveUser } from '@/lib/auth/authorize';
import { getAdminAuth } from '@/lib/firebase/admin';
import { checkRateLimit } from '@/lib/security/rateLimit';
import { getWorkspaceForMember, upsertWorkspaceMember } from '@/lib/workspace/store';

vi.mock('@/lib/auth/authorize', () => ({ requireActiveUser: vi.fn() }));
vi.mock('@/lib/firebase/admin', () => ({ getAdminAuth: vi.fn() }));
vi.mock('@/lib/security/rateLimit', () => ({ checkRateLimit: vi.fn() }));
vi.mock('@/lib/workspace/store', () => ({
  getWorkspaceForMember: vi.fn(),
  listWorkspaceMembers: vi.fn(),
  removeWorkspaceMember: vi.fn(),
  upsertWorkspaceMember: vi.fn(),
}));

function makeReq(body: unknown) {
  return new Request('https://astrasai.in/api/workspaces/ws-1/members', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', origin: 'https://astrasai.in' },
    body: JSON.stringify(body),
  });
}

describe('Workspace members email-only invite', () => {
  const getUserByEmail = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(requireActiveUser).mockResolvedValue({
      user: { uid: 'owner-1', email: 'owner@example.com', role: 'user', plan: 'free' },
    } as never);
    vi.mocked(checkRateLimit).mockResolvedValue({ ok: true, retryAfter: 0 });
    vi.mocked(getWorkspaceForMember).mockResolvedValue({
      role: 'owner',
      workspace: { id: 'ws-1', orgId: 'org-1', name: 'Team' },
    } as never);
    vi.mocked(getAdminAuth).mockReturnValue({ getUserByEmail } as never);
    vi.mocked(upsertWorkspaceMember).mockResolvedValue({
      ok: true,
      created: true,
      member: {
        id: 'ws-1__u-2',
        orgId: 'org-1',
        workspaceId: 'ws-1',
        userId: 'uid-from-auth',
        email: 'teammate@example.com',
        role: 'editor',
        addedBy: 'owner-1',
        createdAt: '2027-01-01T00:00:00Z',
      },
    } as never);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('adds a workspace member using email only by resolving UID server-side', async () => {
    getUserByEmail.mockResolvedValue({ uid: 'uid-from-auth' });
    const res = await POST(makeReq({ email: 'teammate@example.com', role: 'editor' }), {
      params: Promise.resolve({ workspaceId: 'ws-1' }),
    });
    expect(res!.status).toBe(201);
    expect(getUserByEmail).toHaveBeenCalledWith('teammate@example.com');
    expect(upsertWorkspaceMember).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'uid-from-auth',
        email: 'teammate@example.com',
        role: 'editor',
      })
    );
  });

  it('returns generic 400 when optional userId mismatches Firebase Auth record', async () => {
    getUserByEmail.mockResolvedValue({ uid: 'uid-from-auth' });
    const res = await POST(
      makeReq({ userId: 'uid-wrong', email: 'teammate@example.com', role: 'editor' }),
      { params: Promise.resolve({ workspaceId: 'ws-1' }) }
    );
    expect(res!.status).toBe(400);
    expect(upsertWorkspaceMember).not.toHaveBeenCalled();
  });

  it('returns the same generic 400 when email is unknown (prevents enumeration)', async () => {
    getUserByEmail.mockRejectedValue(new Error('auth/user-not-found'));
    const res = await POST(makeReq({ email: 'nobody@example.com', role: 'viewer' }), {
      params: Promise.resolve({ workspaceId: 'ws-1' }),
    });
    expect(res!.status).toBe(400);
    expect(upsertWorkspaceMember).not.toHaveBeenCalled();
  });
});
