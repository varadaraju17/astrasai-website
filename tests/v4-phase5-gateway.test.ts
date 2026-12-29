import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  computeLatencyStats,
  isKnownFreeModel,
  recordModelHealthSample,
  resetModelHealthSamples,
  selectHealthyFreeModel,
} from '@/lib/ai/healthRouter';
import { getPromptVersion, PROMPT_REGISTRY } from '@/lib/ai/promptRegistry';
import {
  buildSemanticCacheKey,
  getSemanticCache,
  purgeWorkspaceSemanticCache,
  resetSemanticCache,
  setSemanticCache,
} from '@/lib/ai/semanticCache';
import { resetInMemoryProviderBudgets } from '@/lib/security/providerBudget';

const routeMocks = vi.hoisted(() => ({
  requireActiveUser: vi.fn(),
  checkRateLimit: vi.fn(),
  isAllowedOrigin: vi.fn(),
  getWorkspaceForMember: vi.fn(),
  isFeatureEnabled: vi.fn(),
  executeGatewayChat: vi.fn(),
}));

vi.mock('@/lib/auth/authorize', () => ({
  requireActiveUser: routeMocks.requireActiveUser,
}));

vi.mock('@/lib/security/rateLimit', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/security/rateLimit')>();
  return {
    ...actual,
    checkRateLimit: routeMocks.checkRateLimit,
  };
});

vi.mock('@/lib/security/http', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/security/http')>();
  return {
    ...actual,
    isAllowedOrigin: routeMocks.isAllowedOrigin,
  };
});

vi.mock('@/lib/workspace/store', () => ({
  getWorkspaceForMember: routeMocks.getWorkspaceForMember,
}));
vi.mock('@/lib/system/settings', () => ({
  getSystemSettings: async () => ({}),
  isFeatureEnabled: routeMocks.isFeatureEnabled,
}));
vi.mock('@/lib/ai/gateway/execute', () => ({
  executeGatewayChat: routeMocks.executeGatewayChat,
}));

import { POST as chatPost } from '@/app/api/gateway/chat/route';
import { POST as streamPost } from '@/app/api/gateway/stream/route';

async function readAllSseEvents(res: Response): Promise<Array<Record<string, unknown>>> {
  const text = await res.text();
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.startsWith('data:'))
    .map((line) => JSON.parse(line.slice(5).trim()) as Record<string, unknown>);
}

describe('V4.0 Phase 5 — Intelligence Optimization', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.clearAllMocks();
    resetSemanticCache();
    resetModelHealthSamples();
    resetInMemoryProviderBudgets();
    process.env.ALLOW_PAID_INFERENCE = 'false';
    process.env.GROQ_API_KEY = 'gsk_test_dummy_key_for_unit_tests_12345';
    process.env.GEMINI_API_KEY = 'AIzaSyDummyKeyForUnitTests1234567890';
    routeMocks.isAllowedOrigin.mockReturnValue(true);
    routeMocks.requireActiveUser.mockResolvedValue({
      user: { uid: 'user-1', email: 'u1@example.com', role: 'user', plan: 'free' },
    });
    routeMocks.checkRateLimit.mockResolvedValue({ ok: true, retryAfter: 0 });
    routeMocks.isFeatureEnabled.mockReturnValue(true);
    routeMocks.getWorkspaceForMember.mockResolvedValue(null);
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.restoreAllMocks();
  });

  it('enforces cross-tenant semantic cache isolation, normalized lookup, TTL expiry, and workspace purge', async () => {
    const baseKey = buildSemanticCacheKey({
      workspaceId: 'ws-alpha',
      aclTag: 'editors',
      modelId: 'groq/gpt-oss-20b',
      normalizedHash: 'abc123',
    });
    expect(baseKey).toBe('ws-alpha:editors:groq/gpt-oss-20b:abc123');
    expect(buildSemanticCacheKey({ modelId: 'groq/gpt-oss-20b', normalizedHash: 'abc123' })).toBe(
      'personal:public:groq/gpt-oss-20b:abc123'
    );

    const t0 = 1_700_000_000_000;
    const stored = await setSemanticCache(
      {
        workspaceId: 'ws-alpha',
        aclTag: 'editors',
        modelId: 'groq/gpt-oss-20b',
        query: 'What is Astras AI pricing?',
      },
      'Starter websites start at ₹15,000.',
      { ttlSeconds: 30, nowMs: t0 }
    );
    expect(stored.stored).toBe(true);

    // Exact hit in same workspace & ACL
    const exactHit = await getSemanticCache(
      {
        workspaceId: 'ws-alpha',
        aclTag: 'editors',
        modelId: 'groq/gpt-oss-20b',
        query: 'What is Astras AI pricing?',
      },
      { nowMs: t0 + 5_000 }
    );
    expect(exactHit?.hit).toBe(true);
    expect(exactHit?.matchType).toBe('exact');

    // Normalized hit (casing, extra whitespace, punctuation)
    const normalizedHit = await getSemanticCache(
      {
        workspaceId: 'ws-alpha',
        aclTag: 'editors',
        modelId: 'groq/gpt-oss-20b',
        query: '  what   is astras ai   pricing??? ',
      },
      { nowMs: t0 + 5_000 }
    );
    expect(normalizedHit?.hit).toBe(true);
    expect(normalizedHit?.matchType).toBe('normalized');
    expect(normalizedHit?.value).toBe('Starter websites start at ₹15,000.');

    // Cross-workspace, cross-ACL, and cross-model misses
    const otherWorkspace = await getSemanticCache(
      {
        workspaceId: 'ws-beta',
        aclTag: 'editors',
        modelId: 'groq/gpt-oss-20b',
        query: 'What is Astras AI pricing?',
      },
      { nowMs: t0 + 5_000 }
    );
    expect(otherWorkspace).toBeNull();

    const otherAcl = await getSemanticCache(
      {
        workspaceId: 'ws-alpha',
        aclTag: 'viewers',
        modelId: 'groq/gpt-oss-20b',
        query: 'What is Astras AI pricing?',
      },
      { nowMs: t0 + 5_000 }
    );
    expect(otherAcl).toBeNull();

    // TTL expiry check
    const expired = await getSemanticCache(
      {
        workspaceId: 'ws-alpha',
        aclTag: 'editors',
        modelId: 'groq/gpt-oss-20b',
        query: 'What is Astras AI pricing?',
      },
      { nowMs: t0 + 31_000 }
    );
    expect(expired).toBeNull();

    // Workspace purge removes only targeted workspace entries
    await setSemanticCache(
      { workspaceId: 'ws-alpha', aclTag: 'public', modelId: 'groq/gpt-oss-20b', query: 'alpha q' },
      'alpha answer',
      { ttlSeconds: 300, nowMs: t0 }
    );
    await setSemanticCache(
      { workspaceId: 'ws-beta', aclTag: 'public', modelId: 'groq/gpt-oss-20b', query: 'beta q' },
      'beta answer',
      { ttlSeconds: 300, nowMs: t0 }
    );
    const purgedCount = await purgeWorkspaceSemanticCache('ws-alpha');
    expect(purgedCount).toBe(1);
    expect(
      await getSemanticCache(
        {
          workspaceId: 'ws-alpha',
          aclTag: 'public',
          modelId: 'groq/gpt-oss-20b',
          query: 'alpha q',
        },
        { nowMs: t0 }
      )
    ).toBeNull();
    expect(
      await getSemanticCache(
        { workspaceId: 'ws-beta', aclTag: 'public', modelId: 'groq/gpt-oss-20b', query: 'beta q' },
        { nowMs: t0 }
      )
    ).not.toBeNull();
  });

  it('never caches or serves cached entries when confidentialOnly is true', async () => {
    const res = await setSemanticCache(
      {
        workspaceId: 'ws-secret',
        aclTag: 'restricted',
        modelId: 'groq/gpt-oss-120b',
        query: 'Confidential payroll question',
      },
      'Sensitive answer',
      { confidentialOnly: true, ttlSeconds: 600 }
    );
    expect(res.stored).toBe(false);
    expect(res.reason).toBe('confidential_bypass');

    // Even if a non-confidential entry existed, confidentialOnly=true must bypass lookup
    await setSemanticCache(
      {
        workspaceId: 'ws-secret',
        aclTag: 'restricted',
        modelId: 'groq/gpt-oss-120b',
        query: 'Shared prompt',
      },
      'Non-confidential value',
      { confidentialOnly: false, ttlSeconds: 600 }
    );
    const bypassRead = await getSemanticCache(
      {
        workspaceId: 'ws-secret',
        aclTag: 'restricted',
        modelId: 'groq/gpt-oss-120b',
        query: 'Shared prompt',
      },
      { confidentialOnly: true }
    );
    expect(bypassRead).toBeNull();
  });

  it('provides versioned prompts and token-budget hints across all Astras AI tasks', () => {
    const expectedTasks = ['chat', 'rag_qa', 'seo_audit', 'invoice_audit', 'brain_plan'] as const;
    for (const taskId of expectedTasks) {
      expect(PROMPT_REGISTRY[taskId]).toBeDefined();
      const latest = getPromptVersion(taskId);
      expect(latest).not.toBeNull();
      expect(latest?.taskId).toBe(taskId);
      expect(latest?.version).toMatch(/^v\d+\.\d+\.\d+$/);
      expect(latest?.systemPrompt.length).toBeGreaterThan(20);
      expect(latest?.tokenBudgetHint.maxInputTokens).toBeGreaterThan(0);
      expect(latest?.tokenBudgetHint.maxOutputTokens).toBeGreaterThan(0);
    }

    const chatV1 = getPromptVersion('chat', 'v1.0.0');
    const chatV11 = getPromptVersion('chat', 'v1.1.0');
    expect(chatV1?.version).toBe('v1.0.0');
    expect(chatV11?.version).toBe('v1.1.0');
    expect(chatV1?.systemPrompt).not.toBe(chatV11?.systemPrompt);
    expect(getPromptVersion('chat', 'v99.0.0')).toBeNull();
    expect(getPromptVersion('unknown_task')).toBeNull();
  });

  it('selects healthiest free-only model by latency, error rate, and quota and blocks paid/unknown models', async () => {
    expect(isKnownFreeModel('groq/gpt-oss-20b')).toBe(true);
    expect(isKnownFreeModel('gpt-4o')).toBe(false);
    expect(isKnownFreeModel('claude-3-5-sonnet')).toBe(false);

    recordModelHealthSample({ modelId: 'groq/gpt-oss-20b', latencyMs: 180, ttftMs: 55, ok: true });
    recordModelHealthSample({ modelId: 'groq/gpt-oss-20b', latencyMs: 220, ttftMs: 65, ok: true });
    recordModelHealthSample({ modelId: 'gemini/3.5-flash-lite', latencyMs: 950, ok: false });
    recordModelHealthSample({ modelId: 'gemini/3.5-flash-lite', latencyMs: 1100, ok: true });

    const selection = await selectHealthyFreeModel({
      tier: 'medium',
      candidates: ['gpt-4o', 'claude-sonnet-4', 'groq/gpt-oss-20b', 'gemini/3.5-flash-lite'],
      healthOverrides: {
        'groq/gpt-oss-20b': { remainingQuotaRatio: 0.9 },
        'gemini/3.5-flash-lite': { remainingQuotaRatio: 0.25 },
      },
    });

    expect(selection.costStatus).toBe('policy_free');
    expect(selection.actualCostUsd).toBeNull();
    expect(selection.selected?.id).toBe('groq/gpt-oss-20b');
    expect(
      selection.rejected.some((r) => r.id === 'gpt-4o' && r.reason === 'paid_or_unknown_blocked')
    ).toBe(true);
    expect(
      selection.rejected.some(
        (r) => r.id === 'claude-sonnet-4' && r.reason === 'paid_or_unknown_blocked'
      )
    ).toBe(true);

    // Even if ALLOW_PAID_INFERENCE is flipped to 'true', paid/unknown models are NEVER returned
    process.env.ALLOW_PAID_INFERENCE = 'true';
    const paidOnlyAttempt = await selectHealthyFreeModel({
      candidates: ['gpt-4o', 'unknown/expensive-model'],
    });
    expect(paidOnlyAttempt.selected).toBeNull();
    expect(paidOnlyAttempt.costStatus).toBe('unknown');
    expect(paidOnlyAttempt.rejected).toHaveLength(2);
  });

  it('computes p50, p95, and ttftMs latency percentiles accurately', () => {
    const stats = computeLatencyStats({
      latenciesMs: [100, 200, 300, 400, 500, 600, 700, 800, 900, 1000],
      startedAtMs: 1_000,
      firstTokenAtMs: 1_145,
      ttftSamplesMs: [80, 100, 120, 145],
    });
    expect(stats.count).toBe(10);
    expect(stats.p50).toBe(500);
    expect(stats.p95).toBe(1000);
    expect(stats.ttftMs).toBe(145);
    expect(stats.ttftP50Ms).toBe(100);
    expect(stats.ttftP95Ms).toBe(145);

    const emptyStats = computeLatencyStats([]);
    expect(emptyStats.count).toBe(0);
    expect(emptyStats.p50).toBe(0);
    expect(emptyStats.p95).toBe(0);
    expect(emptyStats.ttftMs).toBeNull();
  });

  it('enforces auth, origin, rate limit, free-only check, semantic cache hit SSE, and AbortSignal on /api/gateway/stream', async () => {
    // 1. Origin block
    routeMocks.isAllowedOrigin.mockReturnValueOnce(false);
    const forbiddenRes = await streamPost(
      new Request('http://localhost/api/gateway/stream', { method: 'POST' })
    );
    expect(forbiddenRes.status).toBe(403);

    // 2. Rate limit block
    routeMocks.checkRateLimit.mockResolvedValueOnce({ ok: false, retryAfter: 42 });
    const rateLimitedRes = await streamPost(
      new Request('http://localhost/api/gateway/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: 'Hello' }),
      })
    );
    expect(rateLimitedRes.status).toBe(429);

    // 3. Paid model rejected under ALLOW_PAID_INFERENCE=false
    const paidBlockedRes = await streamPost(
      new Request('http://localhost/api/gateway/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: 'Hello', preferredModelId: 'gpt-4o' }),
      })
    );
    expect(paidBlockedRes.status).toBe(403);

    // 4. Semantic cache HIT short-circuits upstream fetch with meta -> delta -> done SSE
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    await setSemanticCache(
      {
        workspaceId: null,
        aclTag: 'user:user-1',
        modelId: 'groq/gpt-oss-20b',
        query: 'Give me JSON status',
        jsonMode: true,
        promptVersion: 'stream-v2/default/0.4/0.95/1024',
      },
      {
        text: '{"ok":true}',
        modelId: 'groq/gpt-oss-20b',
        provider: 'groq',
        promptTokens: 10,
        completionTokens: 5,
        totalTokens: 15,
      }
    );

    const cacheHitRes = await streamPost(
      new Request('http://localhost/api/gateway/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: 'Give me JSON status',
          preferredModelId: 'groq/gpt-oss-20b',
          jsonMode: true,
        }),
      })
    );
    expect(cacheHitRes.status).toBe(200);
    expect(cacheHitRes.headers.get('content-type')).toContain('text/event-stream');
    expect(cacheHitRes.headers.get('x-cache')).toBe('HIT');
    expect(cacheHitRes.headers.get('cache-control')).toContain('no-store');
    expect(fetchSpy).not.toHaveBeenCalled();

    const events = await readAllSseEvents(cacheHitRes);
    expect(events.map((e) => e.type)).toEqual(['meta', 'delta', 'done']);
    expect(events[0]?.cached).toBe(true);
    expect(events[0]?.jsonMode).toBe(true);
    expect(events[1]?.text).toBe('{"ok":true}');
    expect(events[2]?.actualCostUsd).toBeNull();

    // 5. Live upstream SSE streaming emits meta -> delta -> done and skips cache when confidentialOnly=true
    fetchSpy.mockResolvedValueOnce(
      new Response(
        new ReadableStream({
          start(controller) {
            const enc = new TextEncoder();
            controller.enqueue(
              enc.encode(
                'data: {"choices":[{"delta":{"content":"Hello "},"finish_reason":null}]}\n\n'
              )
            );
            controller.enqueue(
              enc.encode(
                'data: {"choices":[{"delta":{"content":"world"},"finish_reason":"stop"}]}\n\n'
              )
            );
            controller.enqueue(
              enc.encode(
                'data: {"choices":[],"usage":{"prompt_tokens":12,"completion_tokens":4,"total_tokens":16}}\n\n'
              )
            );
            controller.enqueue(enc.encode('data: [DONE]\n\n'));
            controller.close();
          },
        }),
        { status: 200, headers: { 'Content-Type': 'text/event-stream' } }
      )
    );

    const liveStreamRes = await streamPost(
      new Request('http://localhost/api/gateway/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: 'Confidential live stream test',
          preferredModelId: 'groq/gpt-oss-20b',
          confidentialOnly: true,
        }),
      })
    );
    expect(liveStreamRes.status).toBe(200);
    expect(liveStreamRes.headers.get('x-cache')).toBe('MISS');
    const liveEvents = await readAllSseEvents(liveStreamRes);
    expect(liveEvents.map((e) => e.type)).toEqual(['meta', 'delta', 'delta', 'done']);
    expect(liveEvents[1]?.text).toBe('Hello ');
    expect(liveEvents[2]?.text).toBe('world');
    expect(liveEvents[3]?.totalTokens).toBe(16);
    expect(liveEvents[3]?.actualCostUsd).toBeNull();
    // Must not have cached confidential response
    const confidentialCached = await getSemanticCache({
      workspaceId: null,
      aclTag: 'user:user-1',
      modelId: 'groq/gpt-oss-20b',
      query: 'Confidential live stream test',
      promptVersion: 'stream-v2/default/0.4/0.95/1024',
    });
    expect(confidentialCached).toBeNull();

    // 6. AbortSignal cancellation prevents upstream calls
    fetchSpy.mockClear();
    const ac = new AbortController();
    ac.abort();
    const abortedRes = await streamPost(
      new Request('http://localhost/api/gateway/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: 'Should abort before upstream',
          preferredModelId: 'groq/gpt-oss-20b',
        }),
        signal: ac.signal,
      })
    );
    expect(abortedRes.status).toBe(499);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('does not mark a disconnected upstream response complete or replay it from cache', async () => {
    const upstream = vi.spyOn(globalThis, 'fetch').mockImplementation(
      async () =>
        new Response('data: {"choices":[{"delta":{"content":"Partial response"}}]}\n\n', {
          headers: { 'Content-Type': 'text/event-stream' },
        })
    );

    const send = () =>
      streamPost(
        new Request('http://localhost/api/gateway/stream', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt: 'Check incomplete response handling',
            preferredModelId: 'groq/gpt-oss-20b',
          }),
        })
      );

    const first = await send();
    expect((await readAllSseEvents(first)).map((event) => event.type)).toEqual([
      'meta',
      'delta',
      'error',
    ]);
    const second = await send();
    expect(second.headers.get('x-cache')).toBe('MISS');
    await readAllSseEvents(second);
    expect(upstream).toHaveBeenCalledTimes(2);
  });

  it('identifies the provider that produces text after an empty attempt', async () => {
    const upstream = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response('data: [DONE]\n\n'))
      .mockResolvedValueOnce(
        new Response(
          'data: {"choices":[{"delta":{"content":"Fallback response"}}]}\n\ndata: [DONE]\n\n'
        )
      );

    const response = await streamPost(
      new Request('http://localhost/api/gateway/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: 'Check empty provider fallback',
          preferredModelId: 'groq/gpt-oss-20b',
          confidentialOnly: true,
        }),
      })
    );
    const events = await readAllSseEvents(response);
    expect(upstream).toHaveBeenCalledTimes(2);
    expect(events.map((event) => event.type)).toEqual(['meta', 'delta', 'done']);
    expect(events[0]?.modelId).not.toBe('groq/gpt-oss-20b');
    expect(events[2]?.modelId).toBe(events[0]?.modelId);
  });

  it('reuses cached responses only for matching users and generation settings', async () => {
    const upstream = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(
        async () =>
          new Response(
            'data: {"choices":[{"delta":{"content":"Completed response"},"finish_reason":"stop"}]}\n\n' +
              'data: [DONE]\n\n',
            { headers: { 'Content-Type': 'text/event-stream' } }
          )
      );

    const send = async (settings: { maxTokens?: number; cacheTtlSeconds?: number } = {}) => {
      const response = await streamPost(
        new Request('http://localhost/api/gateway/stream', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt: 'Check response cache settings',
            preferredModelId: 'groq/gpt-oss-20b',
            ...settings,
          }),
        })
      );
      await readAllSseEvents(response);
      return response.headers.get('x-cache');
    };

    expect(await send()).toBe('MISS');
    expect(await send()).toBe('HIT');
    expect(await send({ maxTokens: 64 })).toBe('MISS');
    expect(await send({ cacheTtlSeconds: 0 })).toBe('MISS');
    routeMocks.requireActiveUser.mockResolvedValue({
      user: { uid: 'user-2', email: 'u2@example.com', role: 'user', plan: 'free' },
    });
    expect(await send()).toBe('MISS');
    expect(upstream).toHaveBeenCalledTimes(4);
  });

  it('enforces the Playground gate, workspace editor access, and workspace confidentiality', async () => {
    const request = () =>
      new Request('http://localhost/api/gateway/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: 'Hello', workspaceId: 'ws-alpha', isConfidential: false }),
      });

    routeMocks.isFeatureEnabled.mockReturnValueOnce(false);
    expect((await chatPost(request())).status).toBe(503);
    expect(routeMocks.getWorkspaceForMember).not.toHaveBeenCalled();
    expect((await chatPost(request())).status).toBe(404);
    expect(routeMocks.getWorkspaceForMember).toHaveBeenCalledWith('ws-alpha', 'user-1', false);

    const workspace = { quota: { confidentialOnly: true } };
    routeMocks.getWorkspaceForMember.mockResolvedValueOnce({ role: 'viewer', workspace });
    expect((await chatPost(request())).status).toBe(403);
    expect(routeMocks.executeGatewayChat).not.toHaveBeenCalled();

    routeMocks.getWorkspaceForMember.mockResolvedValueOnce({ role: 'editor', workspace });
    routeMocks.executeGatewayChat.mockResolvedValueOnce({ ok: true });
    expect((await chatPost(request())).status).toBe(200);
    expect(routeMocks.executeGatewayChat).toHaveBeenCalledWith(
      expect.objectContaining({ prompt: 'Hello', isConfidential: true })
    );
  });
});
