import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST as ask } from '@/app/api/ask/route';
import { POST as generateDemo } from '@/app/api/generate-demo/route';
import { MAX_CHAT_BODY_BYTES, trimHistory } from '@/lib/ai/chatHistory';
import { astrasResponder, astrasStreamResponder } from '@/lib/ai/responder';
import { resetInMemoryCache } from '@/lib/cache/redisCache';
import { resetInMemoryProviderBudgets } from '@/lib/security/providerBudget';
import { resetInMemoryRateLimits } from '@/lib/security/rateLimit';
import { askRequestSchema } from '@/lib/security/schemas';
import { SystemSettingsUnavailable } from '@/lib/system/settings';
import type { ChatMessage } from '@/types';

const stubs = vi.hoisted(() => ({
  after: [] as Array<() => Promise<void>>,
  authenticated: vi.fn(),
  guestUsage: vi.fn(async () => {}),
  userUsage: vi.fn(async () => {}),
  settings: vi.fn(),
}));

vi.mock('next/server', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/server')>()),
  after: (work: () => Promise<void>) => stubs.after.push(work),
}));

vi.mock('@/lib/firebase/admin', () => ({
  getAdminDb: () => ({ collection: () => ({ add: stubs.guestUsage }) }),
}));

vi.mock('@/lib/account/usage', () => ({ recordUserUsage: stubs.userUsage }));

vi.mock('@/lib/auth/session', () => ({
  getOptionalAuthUser: stubs.authenticated,
  buildSignedContextHeaders: () => ({ 'X-Internal-Secret': 'fixture-shared-secret' }),
}));

vi.mock('@/lib/system/settings', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/system/settings')>()),
  getSystemSettings: stubs.settings,
}));

function request(
  path: string,
  body: unknown,
  ip = '192.0.2.1',
  headers?: Record<string, string>
): Request {
  return new Request(`http://localhost:3000${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-real-ip': ip, ...headers },
    body: JSON.stringify(body),
  });
}

function sse(...data: unknown[]): Response {
  return new Response(
    data.map((line) => `data: ${line === '[DONE]' ? line : JSON.stringify(line)}\n\n`).join('')
  );
}

function groqDelta(content: string) {
  return { choices: [{ delta: { content } }] };
}

beforeEach(() => {
  vi.clearAllMocks();
  stubs.after.length = 0;
  stubs.authenticated.mockResolvedValue(null);
  stubs.settings.mockReset().mockResolvedValue({
    askEnabled: true,
    demoEnabled: true,
    askDailyLimit: 100,
    demoDailyLimit: 100,
  });
  for (const name of [
    'GROQ_API_KEY',
    'GROQ_MODEL',
    'GEMINI_API_KEY',
    'OPENROUTER_API_KEY',
    'FASTAPI_URL',
    'UPSTASH_REDIS_REST_URL',
    'UPSTASH_REDIS_REST_TOKEN',
  ]) {
    vi.stubEnv(name, '');
  }
  resetInMemoryCache();
  resetInMemoryRateLimits();
  resetInMemoryProviderBudgets();
});

it('suppresses provider calls for disabled and unavailable AI settings', async () => {
  const network = vi.fn();
  vi.stubGlobal('fetch', network);
  vi.stubEnv('GROQ_API_KEY', 'fixture-groq');
  stubs.settings.mockResolvedValueOnce({ askEnabled: false, askDailyLimit: 100 });
  expect((await ask(request('/api/ask', { query: 'How do I get started?' }))).status).toBe(503);
  stubs.settings.mockRejectedValueOnce(new SystemSettingsUnavailable());
  expect((await ask(request('/api/ask', { query: 'How do I get started?' }))).status).toBe(503);
  expect(network).not.toHaveBeenCalled();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('AI request reliability', () => {
  it('skips the welcome turn and fits long multilingual and heavily escaped transcripts into the API bounds', () => {
    const messages: ChatMessage[] = Array.from({ length: 19 }, (_, index) => ({
      role: index % 2 ? 'assistant' : 'user',
      content: index === 18 ? 'Most recent valid question' : '\u001f\u001e'.repeat(1200),
    }));
    const trimmed = trimHistory([{ role: 'assistant', content: 'Welcome' }, ...messages]);
    expect(trimmed[0]?.role).toBe('user');
    expect(trimmed.at(-1)).toEqual(messages.at(-1));
    expect(trimmed.every((message) => message.content.length <= 1500)).toBe(true);
    expect(
      new TextEncoder().encode(JSON.stringify({ messages: trimmed, stream: true })).length
    ).toBeLessThanOrEqual(MAX_CHAT_BODY_BYTES);
    expect(askRequestSchema.safeParse({ messages: trimmed }).success).toBe(true);
    expect(messages[1].content.length).toBe(2400);
  });

  it('keeps Groq and Gemini fallback order free-only and stops on the shared abort signal', async () => {
    vi.stubEnv('GROQ_API_KEY', 'fixture-groq');
    vi.stubEnv('GEMINI_API_KEY', 'fixture-gemini');
    vi.stubEnv('GROQ_MODEL', 'unapproved-model');
    const models: string[] = [];
    const fetchStub = vi.fn(async (url: string, options: RequestInit) => {
      const body = JSON.parse(String(options.body));
      models.push(body.model ?? url.split('/').at(-1)?.split(':')[0]);
      return new Response('', { status: 429 });
    });
    vi.stubGlobal('fetch', fetchStub);
    const history: ChatMessage[] = [{ role: 'user', content: 'What services are available?' }];
    const controller = new AbortController();
    expect(
      await astrasResponder(history, 'request-id-a', 'guest', controller.signal)
    ).toMatchObject({
      provider: 'fallback',
      ok: false,
    });
    expect(models).toEqual([
      'openai/gpt-oss-120b',
      'openai/gpt-oss-20b',
      'gemini-3.5-flash-lite',
      'gemini-3.1-flash-lite',
    ]);
    resetInMemoryProviderBudgets();
    fetchStub.mockReset();
    fetchStub.mockImplementation(async (_url, options) => {
      controller.abort();
      expect(options.signal?.aborted).toBe(true);
      options.signal?.throwIfAborted();
      return new Response();
    });
    await astrasResponder(history, 'request-id-b', 'guest', controller.signal);
    expect(fetchStub).toHaveBeenCalledTimes(1);
  });

  it('requires Gemini to report normal completion before recording stream success', async () => {
    vi.stubEnv('GEMINI_API_KEY', 'fixture-gemini');
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        sse({
          candidates: [
            {
              content: { parts: [{ text: 'internal', thought: true }, { text: 'Visible reply' }] },
              finishReason: 'STOP',
            },
          ],
        })
      )
    );
    const completion = vi.fn();
    const stream = astrasStreamResponder(
      [{ role: 'user', content: 'A question' }],
      'request-id-c',
      'guest',
      new AbortController().signal,
      completion
    );
    expect(await new Response(stream).text()).toBe('Visible reply');
    expect(completion).toHaveBeenCalledWith({
      text: 'Visible reply',
      ok: true,
      provider: 'gemini',
    });
  });

  it('validates before spending chat quota and caches only confirmed guest streams', async () => {
    vi.stubEnv('GROQ_API_KEY', 'fixture-groq');
    const question = { query: 'Tell me about your website plans', stream: true };
    const reply = 'We offer custom websites and automation.';
    const fetchStub = vi
      .fn()
      .mockResolvedValueOnce(sse(groqDelta(reply)))
      .mockResolvedValueOnce(sse('[DONE]'))
      .mockResolvedValueOnce(sse(groqDelta(reply), '[DONE]'));
    vi.stubGlobal('fetch', fetchStub);

    expect(
      (await ask(request('/api/ask', { messages: [{ role: 'assistant', content: 'Hi' }] }))).status
    ).toBe(400);
    const interrupted = await ask(request('/api/ask', question));
    expect(interrupted.status).toBe(200);
    await expect(interrupted.text()).rejects.toThrow('AI response stream interrupted');
    await stubs.after.shift()?.();
    expect(stubs.guestUsage).toHaveBeenLastCalledWith(expect.objectContaining({ ok: false }));

    resetInMemoryProviderBudgets();
    const complete = await ask(request('/api/ask', question, '192.0.2.2'));
    expect(complete.headers.get('X-Cache')).toBe('MISS');
    expect(await complete.text()).toBe(reply);
    await stubs.after.shift()?.();
    expect(stubs.guestUsage).toHaveBeenLastCalledWith(expect.objectContaining({ ok: true }));

    const hit = await ask(request('/api/ask', question, '192.0.2.3'));
    expect(hit.headers.get('X-Cache')).toBe('HIT');
    expect(await hit.text()).toBe(reply);
    expect(fetchStub).toHaveBeenCalledTimes(3);
  });

  it('admits a FastAPI-only demo and writes upstream tokens only to server-side usage', async () => {
    vi.stubEnv('FASTAPI_URL', 'https://fastapi.example');
    stubs.authenticated.mockResolvedValue({ uid: 'member-id', tier: 'free', role: 'user' });
    const html = `<!DOCTYPE html><html><body><section>${'A demo site. '.repeat(40)}</section></body></html>`;
    const usage = { promptTokens: 25, completionTokens: 50, totalTokens: 75 };
    const fetchStub = vi.fn(async (_url: string, _options: RequestInit) =>
      Response.json({ html, referenceStatus: 'used', usage })
    );
    vi.stubGlobal('fetch', fetchStub);
    const input = {
      businessName: 'Acme',
      industry: 'Design',
      referenceUrl: 'example.com',
      referenceMode: 'rewrite',
    };
    const headers = { 'Idempotency-Key': 'test-preview-request' };
    const demoRequest = () => request('/api/generate-demo', input, '192.0.2.1', headers);
    const response = await generateDemo(demoRequest());
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ html, referenceStatus: 'used' });
    expect((await generateDemo(demoRequest())).status).toBe(409);
    expect(fetchStub).toHaveBeenCalledTimes(1);
    const [url, options] = fetchStub.mock.calls[0];
    expect(url).toBe('https://fastapi.example/api/v1/generate-demo');
    expect(options.headers).toMatchObject({ 'X-Internal-Secret': 'fixture-shared-secret' });
    expect(JSON.parse(String(options.body))).toMatchObject({
      ...input,
      referenceUrl: 'https://example.com/',
    });
    await stubs.after.shift()?.();
    expect(stubs.userUsage).toHaveBeenCalledWith(
      expect.anything(),
      'member-id',
      expect.objectContaining({ provider: 'fastapi', ok: true, ...usage })
    );
  });
  it('does not start local generation when the proxy outcome is unknown', async () => {
    vi.stubEnv('FASTAPI_URL', 'https://fastapi.example');
    vi.stubEnv('GEMINI_API_KEY', 'fixture-gemini');
    stubs.authenticated.mockResolvedValue({ uid: 'member-id', tier: 'free', role: 'user' });
    const fetchStub = vi.fn().mockRejectedValue(new TypeError('connection terminated'));
    vi.stubGlobal('fetch', fetchStub);
    const response = await generateDemo(
      request('/api/generate-demo', {
        businessName: 'Acme',
        industry: 'Design',
      })
    );
    expect(response.status).toBe(504);
    expect(fetchStub).toHaveBeenCalledTimes(1);
    expect(fetchStub.mock.calls[0][1].headers).toMatchObject({
      'X-Generation-Timeout-Ms': '22000',
    });
  });

  it('refunds confirmed FastAPI cooldowns and checks the kill switch before delegation continues', async () => {
    vi.stubEnv('FASTAPI_URL', 'https://fastapi.example');
    stubs.authenticated.mockResolvedValue({ uid: 'quota-member', tier: 'free', role: 'user' });
    const network = vi.fn(() =>
      Promise.resolve(
        Response.json(
          { error: 'Cooldown' },
          {
            status: 429,
            headers: {
              'X-Generation-Execution': 'not-started',
              'Retry-After': '30',
            },
          }
        )
      )
    );
    vi.stubGlobal('fetch', network);
    const demoRequest = (key: string) =>
      request('/api/generate-demo', { businessName: 'Acme', industry: 'Design' }, '192.0.2.1', {
        'Idempotency-Key': key,
      });
    for (let index = 0; index < 4; index++) {
      const response = await generateDemo(demoRequest(`refundable-${index}`));
      expect(response.status).toBe(429);
      expect(response.headers.get('X-Generation-Retryable')).toBe('true');
    }
    expect(network).toHaveBeenCalledTimes(4);
    expect((await generateDemo(demoRequest('refundable-0'))).status).toBe(409);

    const settings = {
      askEnabled: true,
      demoEnabled: true,
      askDailyLimit: 100,
      demoDailyLimit: 100,
    };
    stubs.settings
      .mockResolvedValueOnce(settings)
      .mockResolvedValueOnce({ ...settings, demoEnabled: false });
    network.mockClear().mockResolvedValueOnce(
      Response.json(
        { error: 'Provider returned no output' },
        {
          status: 502,
          headers: {
            'X-Generation-Execution': 'finished',
            'X-Generation-Next-Attempt': '1',
          },
        }
      )
    );
    expect((await generateDemo(demoRequest('paused-before-fallback'))).status).toBe(503);
    expect(network).toHaveBeenCalledTimes(1);
  });
});
