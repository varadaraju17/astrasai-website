import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { executeGatewayChat } from '@/lib/ai/gateway/execute';
import { selectGatewayCandidates } from '@/lib/ai/gateway/router';
import { resetInMemoryProviderBudgets } from '@/lib/security/providerBudget';
import { runGoldenEvaluation } from '@/lib/agent/rag/evalRunner';
import { resolveDocumentVersion } from '@/lib/agent/rag/docVersioning';

describe('Phase 2 Universal LLM Gateway', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    vi.unstubAllEnvs();
    resetInMemoryProviderBudgets();
  });

  afterEach(() => {
    global.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('blocks trainsOnData tiers (Gemini) for confidential requests and prefers zero-training pools', async () => {
    vi.stubEnv('GEMINI_API_KEY', 'fixture-gemini');
    vi.stubEnv('GROQ_API_KEY', 'fixture-groq');
    vi.stubEnv('CLOUDFLARE_ACCOUNT_ID', 'fixture-cf-acct');
    vi.stubEnv('CLOUDFLARE_AI_API_TOKEN', 'fixture-cf-ai-token');
    vi.stubEnv('CLOUDFLARE_API_TOKEN', '');
    vi.stubEnv('OPENROUTER_API_KEY', '');

    const candidates = await selectGatewayCandidates({
      isConfidential: true,
      skipCooldownCheck: true,
    });
    expect(candidates.length).toBeGreaterThan(0);
    expect(candidates.every((c) => !c.trainsOnData)).toBe(true);
    expect(candidates.some((c) => c.provider === 'gemini')).toBe(false);
    expect(candidates.some((c) => c.provider === 'cloudflare')).toBe(true);
  });

  it('fails closed with unverified actual cost when only Gemini is configured for confidential input', async () => {
    vi.stubEnv('GEMINI_API_KEY', 'fixture-gemini');
    vi.stubEnv('GROQ_API_KEY', '');
    vi.stubEnv('OPENROUTER_API_KEY', '');
    vi.stubEnv('CLOUDFLARE_ACCOUNT_ID', '');
    vi.stubEnv('CLOUDFLARE_API_TOKEN', '');

    const res = await executeGatewayChat({
      prompt: 'Secret contract terms',
      isConfidential: true,
    });
    expect(res.ok).toBe(false);
    expect(res.status).toBe(503);
    expect(res.actualCostUsd).toBeNull();
  });

  it('falls back across free providers on 429 and returns shadow cost with unverified actual cost', async () => {
    vi.stubEnv('GROQ_API_KEY', 'fixture-groq');
    vi.stubEnv('CLOUDFLARE_ACCOUNT_ID', 'fixture-cf-acct');
    vi.stubEnv('CLOUDFLARE_API_TOKEN', 'fixture-cf-token');
    vi.stubEnv('GEMINI_API_KEY', '');
    vi.stubEnv('OPENROUTER_API_KEY', '');

    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url.includes('api.groq.com')) {
        return Promise.resolve(
          new Response('rate limited', { status: 429, headers: { 'retry-after': '30' } })
        );
      }
      if (url.includes('api.cloudflare.com')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({ result: { response: 'Fallback reply from Cloudflare.' } }),
            {
              status: 200,
              headers: { 'Content-Type': 'application/json' },
            }
          )
        );
      }
      return Promise.reject(new Error(`Unexpected URL: ${url}`));
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    const res = await executeGatewayChat({
      prompt: 'Hello world',
      preferredModelId: 'groq/gpt-oss-20b',
      tier: 'low',
    });
    expect(res.ok).toBe(true);
    expect(res.provider).toBe('cloudflare');
    expect(res.text).toBe('Fallback reply from Cloudflare.');
    expect(res.actualCostUsd).toBeNull();
  });

  it('appends an explicit warning when an OpenAI-compatible provider returns finish_reason=length', async () => {
    vi.stubEnv('OPENROUTER_API_KEY', 'test-or-key');
    global.fetch = vi.fn(async () => {
      return new Response(
        JSON.stringify({
          choices: [
            {
              message: { content: '1) Starter price: INR 15,000' },
              finish_reason: 'length',
            },
          ],
          usage: { prompt_tokens: 100, completion_tokens: 180, total_tokens: 280 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as unknown as typeof fetch;

    const res = await executeGatewayChat({
      preferredModelId: 'openrouter/free',
      prompt: 'Give price and SLA',
      maxTokens: 180,
      temperature: 0.1,
    });
    expect(res.ok).toBe(true);
    expect(res.text).toContain('Output reached the token limit and may be incomplete.');
  });
});

describe('Phase 2 RAG Evaluations (MRR, nDCG, Context Precision)', () => {
  it('computes deterministic retrieval ranking metrics at zero LLM cost', () => {
    const chunks = [
      {
        id: 1,
        label: 'Pricing',
        heading: 'Pricing',
        text: 'Enterprise plans start at INR 25000 per month with SLA.',
        chars: 56,
      },
      {
        id: 2,
        label: 'Refund',
        heading: 'Refunds',
        text: 'Refund requests are processed within 7 business days after approval.',
        chars: 68,
      },
      {
        id: 3,
        label: 'About',
        heading: 'About',
        text: 'Astras AI builds web platforms and automation systems.',
        chars: 54,
      },
    ];
    const report = runGoldenEvaluation(chunks, [
      {
        id: 'c1',
        question: 'What is the refund window?',
        expectedTerms: ['refund', '7 business days'],
      },
      {
        id: 'c2',
        question: 'How much are enterprise plans?',
        expectedTerms: ['INR 25000', 'SLA'],
      },
    ]);
    expect(report.totalCases).toBe(2);
    expect(report.hitRatePercent).toBe(100);
    expect(report.mrr).toBeGreaterThan(0.5);
    expect(report.avgNdcgAtK).toBeGreaterThan(0);
    expect(report.avgContextPrecision).toBeGreaterThan(0);
  });
});

describe('Phase 2 Document Deduplication & Versioning', () => {
  it('detects normalized exact duplicates and supersedes prior versions on updates', () => {
    const first = resolveDocumentVersion(
      [],
      'policy.md',
      'Refund policy:   7 days.',
      '2026-12-26T10:00:00Z'
    );
    expect(first.duplicate).toBe(false);
    expect(first.record.version).toBe(1);
    expect(first.record.status).toBe('active');

    const dup = resolveDocumentVersion(
      first.updatedExisting,
      'policy.md',
      'Refund policy: 7 days.\r\n',
      '2026-12-26T10:05:00Z'
    );
    expect(dup.duplicate).toBe(true);
    expect(dup.record.version).toBe(1);

    const updated = resolveDocumentVersion(
      first.updatedExisting,
      'policy.md',
      'Refund policy: 14 days.',
      '2026-12-26T10:10:00Z'
    );
    expect(updated.duplicate).toBe(false);
    expect(updated.record.version).toBe(2);
    expect(updated.record.supersedesVersion).toBe(1);
    expect(updated.updatedExisting[0].status).toBe('superseded');
    expect(updated.updatedExisting[1].status).toBe('active');
  });
});
