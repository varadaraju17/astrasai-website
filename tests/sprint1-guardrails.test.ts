import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getProviderDailyLimit,
  isApprovedFreeModel,
  isFreeOnlyMode,
  MODEL_FREE_TIER_LIMITS,
  reserveModelCall,
  resetInMemoryProviderBudgets,
} from '@/lib/security/providerBudget';
import { executeRegisteredTool, listRegisteredTools } from '@/lib/agent/tools/registry';
import { OPTIONS as widgetOptions } from '@/app/api/tools/rag-widget-chat/route';

describe('Zero-cost inference guardrails', () => {
  beforeEach(() => {
    vi.unstubAllEnvs();
    resetInMemoryProviderBudgets();
  });

  it('defaults to strict free-only mode and blocks unapproved/paid models', async () => {
    vi.stubEnv('ALLOW_PAID_INFERENCE', '');
    expect(isFreeOnlyMode()).toBe(true);
    expect(isApprovedFreeModel('groq', 'paid-enterprise-model')).toEqual({
      allowed: false,
      reason: 'paid_blocked',
    });

    const blocked = await reserveModelCall('groq', 'paid-enterprise-model');
    expect(blocked.ok).toBe(false);
    expect(blocked.reason).toBe('paid_blocked');
  });

  it('blocks models that train on user data when handling confidential payloads', async () => {
    const check = isApprovedFreeModel('gemini', 'gemini-3.5-flash-lite', {
      isConfidential: true,
    });
    expect(check).toEqual({ allowed: false, reason: 'confidential_blocked' });

    const res = await reserveModelCall('gemini', 'gemini-3.5-flash-lite', {
      isConfidential: true,
    });
    expect(res.ok).toBe(false);
    expect(res.reason).toBe('confidential_blocked');
  });

  it('keeps default daily caps aligned with verified Dec 2026 free-tier limits', () => {
    vi.stubEnv('GROQ_PROVIDER_DAILY_LIMIT', '');
    vi.stubEnv('OPENROUTER_PROVIDER_DAILY_LIMIT', '');
    vi.stubEnv('GEMINI_PROVIDER_DAILY_LIMIT', '');
    vi.stubEnv('CLOUDFLARE_PROVIDER_DAILY_LIMIT', '');

    expect(getProviderDailyLimit('openrouter')).toBeLessThanOrEqual(50);
    expect(getProviderDailyLimit('groq')).toBeLessThanOrEqual(300);
    expect(MODEL_FREE_TIER_LIMITS['groq:openai/gpt-oss-120b']?.rpd).toBe(100);
    expect(MODEL_FREE_TIER_LIMITS['groq:openai/gpt-oss-20b']?.rpd).toBe(100);
    expect(MODEL_FREE_TIER_LIMITS['openrouter:openrouter/free']?.rpd).toBe(50);
  });

  it('tracks independent per-model quotas on Groq without invoking paid fallback', async () => {
    const a = await reserveModelCall('groq', 'openai/gpt-oss-120b', { estimatedTokens: 500 });
    const b = await reserveModelCall('groq', 'openai/gpt-oss-20b', { estimatedTokens: 500 });
    expect(a.ok).toBe(true);
    expect(b.ok).toBe(true);
  });
});

describe('Unified Zod Tool Registry', () => {
  it('lists zero-cost MCP-exposable tools', () => {
    const tools = listRegisteredTools({ mcpOnly: true, zeroCostOnly: true });
    const ids = tools.map((t) => t.id);
    expect(ids).toContain('audit_seo_html');
    expect(ids).toContain('extract_claim_evidence');
    expect(ids).toContain('audit_invoice_csv');
    expect(ids).toContain('search_supplied_text');
  });

  it('enforces allowlist and schema validation before execution', async () => {
    const denied = await executeRegisteredTool(
      'audit_seo_html',
      { url: 'https://example.com', html: '<h1>Hello</h1>' },
      { requestId: 'req-1' },
      { allowlist: ['extract_claim_evidence'] }
    );
    expect(denied.ok).toBe(false);
    expect(denied.error).toMatch(/allowlist/i);

    const invalid = await executeRegisteredTool(
      'audit_seo_html',
      { url: 'not-a-url', html: '' },
      { requestId: 'req-2' }
    );
    expect(invalid.ok).toBe(false);
    expect(invalid.error).toMatch(/schema/i);
  });

  it('executes zero-token SEO and claim evidence tools deterministically', async () => {
    const seo = await executeRegisteredTool(
      'audit_seo_html',
      {
        url: 'https://astrasai.in',
        html: '<html><head><title>Astras AI</title></head><body><h1>Hello</h1></body></html>',
      },
      { requestId: 'req-3' }
    );
    expect(seo.ok).toBe(true);
    expect(seo.tokensUsed).toBe(0);

    const claims = await executeRegisteredTool(
      'extract_claim_evidence',
      {
        text: 'According to the 2026 report, adoption increased by 45% across enterprises worldwide.',
      },
      { requestId: 'req-4' }
    );
    expect(claims.ok).toBe(true);
    expect(claims.tokensUsed).toBe(0);
  });
});

describe('RAG Widget CORS hardening', () => {
  it('rejects arbitrary cross-origin OPTIONS preflight without widgetId', async () => {
    const req = new Request('https://astrasai.in/api/tools/rag-widget-chat', {
      method: 'OPTIONS',
      headers: { Origin: 'https://evil.example' },
    });
    const res = await widgetOptions(req);
    expect(res.status).toBe(403);
    expect(res.headers.get('Access-Control-Allow-Origin')).toBeNull();
  });

  it('allows same-origin OPTIONS preflight from astrasai.in', async () => {
    const req = new Request('https://astrasai.in/api/tools/rag-widget-chat', {
      method: 'OPTIONS',
      headers: { Origin: 'https://astrasai.in' },
    });
    const res = await widgetOptions(req);
    expect(res.status).toBe(204);
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('https://astrasai.in');
  });
});
