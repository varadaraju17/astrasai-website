import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  requireActiveUser: vi.fn(),
  fetchPublicHtml: vi.fn(),
  runOrchestratedTask: vi.fn(),
  checkRateLimit: vi.fn(),
  isSkillEnabled: vi.fn(),
  getWorkspaceForMember: vi.fn(),
}));

vi.mock('@/lib/auth/authorize', () => ({ requireActiveUser: mocks.requireActiveUser }));
vi.mock('@/lib/demo/referenceExtractor', () => ({ fetchPublicHtml: mocks.fetchPublicHtml }));
vi.mock('@/lib/agent/orchestrator/engine', () => ({
  runOrchestratedTask: mocks.runOrchestratedTask,
}));
vi.mock('@/lib/security/rateLimit', () => ({
  checkRateLimit: mocks.checkRateLimit,
  getUtcDayBucket: () => '2026-01-01',
}));
vi.mock('@/lib/system/settings', () => ({
  getSystemSettings: async () => ({}),
  isFeatureEnabled: () => true,
  isSkillEnabled: mocks.isSkillEnabled,
}));
vi.mock('@/lib/workspace/store', () => ({ getWorkspaceForMember: mocks.getWorkspaceForMember }));

import { POST } from '@/app/api/brain/route';

async function request(goal: string, options: Record<string, unknown> = {}) {
  const response = await POST(
    new Request('http://localhost:3000/api/brain', {
      method: 'POST',
      headers: { Origin: 'http://localhost:3000', 'Content-Type': 'application/json' },
      body: JSON.stringify({ goal, execute: true, ...options }),
    })
  );
  if (!response) throw new Error('Expected the Brain route to return an HTTP response.');
  return response;
}

describe('V4.2 Brain API planning and execution', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.requireActiveUser.mockResolvedValue({ user: { uid: 'member', role: 'user' } });
    mocks.checkRateLimit.mockResolvedValue({ ok: true });
    mocks.isSkillEnabled.mockReturnValue(true);
    mocks.runOrchestratedTask.mockResolvedValue({ status: 'completed', answer: 'Fixture result' });
  });

  it('returns the compound plan without spending quota or starting a partial run', async () => {
    const response = await request(
      'Audit SEO on https://example.com and write a marketing campaign'
    );
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(body.mode).toBe('plan');
    expect(body.plan.needsClarification).toBe(true);
    expect(body.subIntents.map(({ intent }: { intent: string }) => intent)).toEqual([
      'seo_audit',
      'marketing_campaign',
    ]);
    expect(mocks.checkRateLimit).not.toHaveBeenCalled();
    expect(mocks.fetchPublicHtml).not.toHaveBeenCalled();
    expect(mocks.runOrchestratedTask).not.toHaveBeenCalled();
  });

  it('runs the registered SEO agent with fetched evidence and workspace policy', async () => {
    mocks.getWorkspaceForMember.mockResolvedValue({
      role: 'editor',
      workspace: { quota: { confidentialOnly: true } },
    });
    mocks.fetchPublicHtml.mockResolvedValue({
      html: '<title>Fixture</title>',
      finalUrl: 'https://example.com/landing',
    });
    const response = await request('Run an SEO audit on https://example.com', {
      workspaceId: 'test-workspace',
    });
    expect(response.status).toBe(200);
    expect((await response.json()).mode).toBe('executed');
    expect(mocks.fetchPublicHtml).toHaveBeenCalledWith(
      new URL('https://example.com'),
      expect.any(AbortSignal)
    );
    expect(mocks.runOrchestratedTask).toHaveBeenCalledWith(
      expect.objectContaining({
        suppliedHtml: '<title>Fixture</title>',
        suppliedUrl: 'https://example.com/landing',
        agent: expect.objectContaining({
          name: 'SEO Research Assistant',
          allowedTools: ['audit_seo_html'],
          confidentialOnly: true,
        }),
      })
    );
  });

  it('returns a source failure before synthesis when the SEO fetch has no evidence', async () => {
    mocks.fetchPublicHtml.mockResolvedValue({ html: null, finalUrl: 'https://example.com/' });
    const response = await request('Run an SEO audit on https://example.com');
    expect(response.status).toBe(422);
    expect(mocks.runOrchestratedTask).not.toHaveBeenCalled();
  });

  it('leaves fetch and inference idle when the delegated SEO skill is paused', async () => {
    mocks.isSkillEnabled.mockReturnValue(false);
    const response = await request('Run an SEO audit on https://example.com');
    expect(response.status).toBe(503);
    expect(mocks.fetchPublicHtml).not.toHaveBeenCalled();
    expect(mocks.runOrchestratedTask).not.toHaveBeenCalled();
  });

  it('requires editor access before quota, even when the task can be planned without a model', async () => {
    mocks.getWorkspaceForMember.mockResolvedValue({
      role: 'viewer',
      workspace: { quota: { confidentialOnly: false } },
    });
    const response = await request('Prepare a sales proposal for a regional buyer', {
      workspaceId: 'test-workspace',
    });
    expect(response.status).toBe(403);
    expect(mocks.checkRateLimit).not.toHaveBeenCalled();
    expect(mocks.runOrchestratedTask).not.toHaveBeenCalled();
  });
});
