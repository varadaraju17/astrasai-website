import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  formatMaintenanceResponse,
  checkAutoMaintenance,
  reserveProviderCall,
  resetInMemoryProviderBudgets,
} from '@/lib/security/providerBudget';
import { resetInMemoryRateLimits } from '@/lib/security/rateLimit';
import { fallbackAnswer } from '@/lib/ai/streamUtils';
import { sanitizeGeneratedHtml } from '@/lib/demo/htmlSanitizer';
import { redactSensitivePromptText } from '@/lib/agent/policyGuard';
import { verifyAnswerCitations } from '@/lib/agent/rag/citationVerifier';
import { auditInvoiceLineItems } from '@/lib/agent/skills/invoiceAudit';

beforeEach(() => {
  vi.unstubAllEnvs();
  resetInMemoryRateLimits();
  resetInMemoryProviderBudgets();
});

describe('deep audit P0/P1/P2 regressions', () => {
  it('triggers auto-maintenance at the hard daily threshold with UTC refill ETA and no vendor leaks', async () => {
    vi.stubEnv('GEMINI_PROVIDER_DAILY_LIMIT', '10');
    vi.stubEnv('PROVIDER_SOFT_LIMIT_PCT', '80');
    vi.stubEnv('PROVIDER_HARD_LIMIT_PCT', '90');
    for (let i = 0; i < 8; i++) {
      const r = await reserveProviderCall('gemini');
      expect(r.ok).toBe(true);
    }
    const ninth = await reserveProviderCall('gemini');
    expect(ninth.ok).toBe(true);
    expect(ninth.nearLimit).toBe(true);

    const tenth = await reserveProviderCall('gemini');
    expect(tenth.ok).toBe(false);
    expect(tenth.underMaintenance).toBe(true);
    expect(tenth.retryAfterIso).toMatch(/T00:00:00\.000Z$/);

    const status = await checkAutoMaintenance(['gemini']);
    expect(status.underMaintenance).toBe(true);
    expect(status.message).not.toMatch(/gemini|groq|openrouter|cloudflare/i);

    const payload = formatMaintenanceResponse(status.retryAfter, status.retryAfterIso);
    expect(payload.underMaintenance).toBe(true);
    expect(payload.error).not.toMatch(/gemini|groq|openrouter|cloudflare/i);
  });

  it('prevents fallbackAnswer greeting false positives on words containing "hi"', () => {
    for (const q of [
      'Which architecture works best for my app?',
      'Explain this design pattern while scaling.',
      'What are their deliverables?',
    ]) {
      expect(fallbackAnswer(q)).not.toMatch(/Hello! I'm Astra/i);
    }
    expect(fallbackAnswer('Hi there')).toMatch(/Hello! I'm Astra/i);
  });

  it('strips event handlers, obfuscated javascript URIs, CSS @import, and dangerous inline scripts', () => {
    const dirty = `<!DOCTYPE html><html><head>
      <style>@import url("https://evil.example/a.css"); body { background: url(https://track.example/p.png); }</style>
    </head><body>
      <img src="https://safe.example/ok.png" onerror="alert(1)">
      <a href=javascript:alert(1)>unquoted</a>
      <a href="&#106;avascript:alert(1)">entity</a>
      <svg><a xlink:href="javascript:alert(2)">svg</a></svg>
      <script>document.cookie = 'x'; fetch('https://evil.example');</script>
      <iframe title="a>b" src="https://evil.example"></iframe>
    </body></html>`;
    const clean = sanitizeGeneratedHtml(dirty);
    expect(clean).not.toMatch(/onerror\s*=/i);
    expect(clean).not.toMatch(/javascript:/i);
    expect(clean).not.toMatch(/&#106;avascript:/i);
    expect(clean).not.toContain('@import');
    expect(clean).not.toContain('track.example');
    expect(clean).not.toContain('document.cookie');
    expect(clean).not.toContain('<iframe');
  });

  it('redacts Luhn-valid card numbers without mangling unrelated IDs', () => {
    const text = 'Order 1234567890123456 paid with card 4111 1111 1111 1111';
    const redacted = redactSensitivePromptText(text);
    expect(redacted).toContain('1234567890123456');
    expect(redacted).not.toContain('4111 1111 1111 1111');
    expect(redacted).toContain('[REDACTED_CARD]');
  });

  it('marks uncited zero-check answers unverified instead of 90% faithful', () => {
    const res = verifyAnswerCitations('General qualitative advice without numbers or citations.', [
      { id: 1, text: 'Invoice total is INR 500.' },
    ]);
    expect(res.status).toBe('unverified');
    expect(res.faithfulnessScore).toBe(50);
  });

  it('avoids false 0-day duplicates on missing dates and preserves mixed-currency totals', () => {
    const report = auditInvoiceLineItems([
      { vendor: 'CloudCo', date: '', amount: 100, currency: 'INR', description: 'Line A' },
      { vendor: 'CloudCo', date: '', amount: 100, currency: 'USD', description: 'Line B' },
      { vendor: 'CloudCo', date: '', amount: 100, currency: 'INR', description: 'Line C' },
    ]);
    expect(report.findings.some((f) => f.kind === 'duplicate')).toBe(false);
    expect(report.mixedCurrencies).toBe(true);
    expect(report.currencyTotals?.INR).toBe(200);
    expect(report.currencyTotals?.USD).toBe(100);
  });
});
