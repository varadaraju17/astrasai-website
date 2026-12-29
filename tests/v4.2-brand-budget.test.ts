import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  checkQuota: vi.fn(),
  reserve: vi.fn(),
  fetch: vi.fn(),
}));

vi.mock('@/lib/auth/authorize', () => ({
  requireActiveUser: async () => ({ user: { uid: 'fixture-user', plan: 'free' } }),
}));
vi.mock('@/lib/firebase/admin', () => ({ getAdminDb: () => null }));
vi.mock('@/lib/security/providerBudget', () => ({
  reserveModelCall: mocks.reserve,
  recordProviderTokens: vi.fn(),
  checkAutoMaintenance: async () => ({ underMaintenance: false }),
}));
vi.mock('@/lib/security/rateLimit', () => ({
  checkRateLimit: mocks.checkQuota,
  getUtcDayBucket: () => '2026-01-01',
}));
vi.mock('@/lib/system/settings', () => ({
  getSystemSettings: async () => ({}),
  isSkillEnabled: () => true,
}));

import { POST } from '@/app/api/tools/brand-snapshot/route';

const request = () =>
  new Request('http://localhost:3000/api/tools/brand-snapshot', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:3000' },
    body: JSON.stringify({
      brandName: 'Fixture Brand',
      industry: 'Software',
      consentFreeTierAi: true,
    }),
  });

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal('fetch', mocks.fetch);
  vi.stubEnv('GEMINI_API_KEY', 'fixture');
  vi.stubEnv('GROQ_API_KEY', 'fixture');
  vi.stubEnv('OPENROUTER_API_KEY', 'fixture');
  mocks.checkQuota.mockResolvedValue({ ok: true });
  mocks.reserve.mockResolvedValue({ ok: false });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it('fails closed before provider admission if the daily quota is unavailable', async () => {
  mocks.checkQuota.mockResolvedValue({ ok: false, unavailable: true });

  expect((await POST(request())).status).toBe(503);
  expect(mocks.checkQuota).toHaveBeenCalledWith(
    'brand-day:2026-01-01',
    'fixture-user',
    3,
    86_400,
    expect.any(AbortSignal),
    { failClosed: true }
  );
  expect(mocks.reserve).not.toHaveBeenCalled();
  expect(mocks.fetch).not.toHaveBeenCalled();
});

it('seeks capacity for each free model and skips provider requests when denied', async () => {
  expect((await POST(request())).status).toBe(503);
  expect(mocks.reserve.mock.calls.map(([provider, model]) => [provider, model])).toEqual([
    ['gemini', 'gemini-3.5-flash-lite'],
    ['groq', 'openai/gpt-oss-20b'],
    ['openrouter', 'openrouter/free'],
  ]);
  for (const [, , options] of mocks.reserve.mock.calls) {
    expect(options.estimatedTokens).toBeGreaterThan(700);
    expect(options.signal).toBeInstanceOf(AbortSignal);
  }
  expect(mocks.fetch).not.toHaveBeenCalled();
});
