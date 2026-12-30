import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { protectOutboundMessages, protectOutboundPrompt } from '@/lib/shield/egressGuard';
import { callGemini, callOpenRouter } from '@/lib/demo/providers';
import { classifyIntentWithLlm } from '@/lib/agent/llmRouter';

describe('Astras AI Shield — Outbound Egress Enforcement', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    process.env.GEMINI_API_KEY = 'synthetic-test-key-not-real-000000';
    process.env.GROQ_API_KEY = 'synthetic-test-key-not-real-000000';
    process.env.ALLOW_PAID_INFERENCE = 'false';
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('blocks high-risk credentials for unknown destinations (fail-closed default)', () => {
    const res = protectOutboundPrompt('token sk-1234567890abcdefghij123456', {
      destinationId: 'unregistered-webhook',
    });
    expect(res.allowed).toBe(false);
    expect(res.blockedReason).toBe('high_risk_secret_blocked');
  });

  it('redacts every turn in outbound multi-message chat arrays', () => {
    const res = protectOutboundMessages(
      [
        { role: 'system', content: 'Support bot for contact@example.invalid' },
        { role: 'user', content: 'Aadhaar: 2341 2341 2341, UPI demo@okaxis, PAN ABCDE1234F' },
      ],
      { destinationId: 'groq' }
    );
    expect(res.allowed).toBe(true);
    const joined = res.messages.map((m) => m.content).join('\n');
    expect(joined).not.toContain('contact@example.invalid');
    expect(joined).not.toContain('2341 2341 2341');
    expect(joined).not.toContain('demo@okaxis');
    expect(joined).not.toContain('ABCDE1234F');
    expect(res.categories.aadhaar).toBe(1);
    expect(res.categories.upi).toBe(1);
    expect(res.categories.pan).toBe(1);
    expect(res.categories.email).toBe(1);
  });

  it('prevents raw Indian PII from crossing demo/providers callGemini & callOpenRouter transports', async () => {
    const capturedBodies: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init?: RequestInit) => {
        capturedBodies.push(String(init?.body ?? ''));
        return new Response(
          JSON.stringify({
            candidates: [
              { content: { parts: [{ text: '<!doctype html><html><body>ok</body></html>' }] } },
            ],
            choices: [{ message: { content: '<!doctype html><html><body>ok</body></html>' } }],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      })
    );

    const dirtyBrief =
      'Clinic website. Contact founder@example.invalid, UPI pay.demo@okaxis, Aadhaar ೨೩೪೧ ೨೩೪೧ ೨೩೪೧, PAN ABCDE1234F, +91 9876543210';

    const ac = new AbortController();
    await callGemini('synthetic-test-key', 'gemini-3.5-flash-lite', dirtyBrief, ac.signal);
    await callOpenRouter('synthetic-test-key', dirtyBrief, ac.signal);

    expect(capturedBodies).toHaveLength(2);
    for (const body of capturedBodies) {
      expect(body).not.toContain('founder@example.invalid');
      expect(body).not.toContain('pay.demo@okaxis');
      expect(body).not.toContain('೨೩೪೧');
      expect(body).not.toContain('ABCDE1234F');
      expect(body).not.toContain('9876543210');
      expect(body).toContain('[EMAIL_1]');
      expect(body).toContain('[UPI_1]');
    }
  });

  it('prevents raw Indian PII from crossing llmRouter classifyIntentWithLlm transport', async () => {
    let sentBody = '';
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init?: RequestInit) => {
        sentBody = String(init?.body ?? '');
        return new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    skillId: 'chat',
                    confidence: 0.9,
                    reason: 'general',
                  }),
                },
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      })
    );

    await classifyIntentWithLlm(
      'Check my PAN ABCDE1234F and UPI user@ybl linked to demo@example.invalid please'
    );

    expect(sentBody).not.toBe('');
    expect(sentBody).not.toContain('ABCDE1234F');
    expect(sentBody).not.toContain('user@ybl');
    expect(sentBody).not.toContain('demo@example.invalid');
    expect(sentBody).toContain('[PAN_1]');
    expect(sentBody).toContain('[UPI_1]');
    expect(sentBody).toContain('[EMAIL_1]');
  });
});
