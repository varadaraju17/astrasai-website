import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  analyzeWebsiteForDpdp,
  discoverPrivacyPolicyUrl,
  exportWebsiteScanMarkdown,
  isSameSiteHost,
} from '@/lib/shield/dpdpWebsiteScan';

vi.mock('@/lib/security/http', async () => {
  const actual = await vi.importActual<typeof import('@/lib/security/http')>('@/lib/security/http');
  return {
    ...actual,
    isAllowedOrigin: vi.fn(() => true),
    getClientIp: vi.fn(() => '203.0.113.10'),
  };
});

vi.mock('@/lib/security/rateLimit', () => ({
  checkRateLimit: vi.fn(async () => ({ ok: true, retryAfter: 0 })),
}));

vi.mock('@/lib/system/settings', () => ({
  getSystemSettings: vi.fn(async () => ({})),
  isSkillEnabled: vi.fn(() => true),
}));

vi.mock('@/lib/demo/referenceExtractor', () => ({
  fetchPublicHtmlWithHeaders: vi.fn(),
}));

import { POST } from '@/app/api/tools/dpdp-scan/route';
import { fetchPublicHtmlWithHeaders } from '@/lib/demo/referenceExtractor';
import { isAllowedOrigin } from '@/lib/security/http';
import { checkRateLimit } from '@/lib/security/rateLimit';

describe('isSameSiteHost', () => {
  it('allows apex <-> www variants on the same protocol/port', () => {
    expect(isSameSiteHost('https://acme.in/', 'https://www.acme.in/privacy')).toBe(true);
    expect(isSameSiteHost('https://www.acme.in/', 'https://acme.in/privacy')).toBe(true);
  });

  it('rejects different hosts and protocol downgrades', () => {
    expect(isSameSiteHost('https://acme.in/', 'https://other.in/privacy')).toBe(false);
    expect(isSameSiteHost('https://acme.in/', 'http://www.acme.in/privacy')).toBe(false);
  });
});

describe('discoverPrivacyPolicyUrl', () => {
  it('prefers same-site privacy notice links (including www) over external links', () => {
    const html = `
      <footer>
        <a href="https://other.example/privacy">External Privacy</a>
        <a href="https://www.acme.in/privacy-policy">Privacy Policy</a>
      </footer>
    `;
    expect(discoverPrivacyPolicyUrl(html, 'https://acme.in/')).toBe(
      'https://www.acme.in/privacy-policy'
    );
  });

  it('ignores commented-out and inline-script privacy links', () => {
    const html = `
      <!-- <a href="/old-privacy">Privacy Policy</a> -->
      <script>const tpl = '<a href="/fake-privacy">Privacy Policy</a>';</script>
      <main><p>No real privacy link here.</p></main>
    `;
    expect(discoverPrivacyPolicyUrl(html, 'https://acme.in/')).toBeNull();
  });

  it('ignores javascript: and mailto: pseudo links', () => {
    const html = `
      <a href="javascript:void(0)">Privacy Policy</a>
      <a href="mailto:privacy@acme.in">Privacy Notice</a>
    `;
    expect(discoverPrivacyPolicyUrl(html, 'https://acme.in/')).toBeNull();
  });
});

describe('analyzeWebsiteForDpdp', () => {
  it('identifies positive signals, CMP detection, and hardening headers without claiming certification', () => {
    const homeHtml = `
      <!doctype html>
      <html lang="en">
        <head>
          <link rel="alternate" hreflang="hi-IN" href="https://acme.in/hi" />
          <script src="https://www.googletagmanager.com/gtag/js?id=G-123"></script>
          <script src="https://cdn-cookieyes.com/client_data/abc/script.js"></script>
        </head>
        <body>
          <main><h1>Acme India</h1><p>Welcome to our SaaS platform for Indian businesses. Trusted by teams across Bengaluru, Mumbai, and Delhi with transparent privacy engineering, documented retention windows, customer support, multilingual notices, and clear consent controls built for modern enterprises.</p></main>
          <nav><a href="/hi">हिन्दी</a></nav>
          <footer><a href="/privacy">Privacy Notice</a></footer>
        </body>
      </html>
    `;
    const privacyHtml = `
      <html><body><main>
        <h1>Privacy Notice</h1>
        <p>Last updated: January 2027.</p>
        <p>We explain the exact purpose of why we collect personal data.</p>
        <p>You may withdraw consent at any time or request access, correction, and erasure of your data.</p>
        <p>Retention schedule: account records are stored for 180 days unless subject to a legal hold.</p>
        <p>Contact our Grievance Officer / DPO at privacy@acme.in.</p>
      </main></body></html>
    `;

    const result = analyzeWebsiteForDpdp({
      scannedUrl: 'https://acme.in/',
      finalUrl: 'https://acme.in/',
      statusCode: 200,
      html: homeHtml,
      headers: {
        'strict-transport-security': 'max-age=31536000; includeSubDomains',
        'content-security-policy': "default-src 'self'",
        'x-content-type-options': 'nosniff',
        'referrer-policy': 'strict-origin-when-cross-origin',
        'x-frame-options': 'DENY',
        'permissions-policy': 'camera=(), microphone=()',
      },
      privacyPage: {
        url: 'https://acme.in/privacy',
        fetched: true,
        statusCode: 200,
        html: privacyHtml,
      },
      nowIso: '2027-01-01T11:00:00.000Z',
      durationMs: 245,
    });

    expect(result.isJsRendered).toBe(false);
    expect(result.durationMs).toBe(245);
    expect(result.privacyPageUrl).toBe('https://acme.in/privacy');
    expect(result.thirdPartyTrackers).toContain('Google Tag Manager (www.googletagmanager.com)');
    expect(result.suggestedAnswers.notice_versioned).toBe(true);
    expect(result.suggestedAnswers.notice_languages).toBe(true);
    expect(result.suggestedAnswers.retention_and_holds).toBe(true);
    expect(result.suggestedAnswers.rights_erasure_receipts).toBe(true);

    const trackerCheck = result.checks.find((c) => c.id === 'third_party_trackers');
    expect(trackerCheck?.status).toBe('manual');
    expect(trackerCheck?.evidence.some((e) => e.includes('CookieYes'))).toBe(true);

    const httpsCheck = result.checks.find((c) => c.id === 'https_and_headers');
    expect(httpsCheck?.evidence.some((e) => e.includes('X-Frame-Options'))).toBe(true);
    expect(httpsCheck?.evidence.some((e) => e.includes('Permissions-Policy'))).toBe(true);

    const md = exportWebsiteScanMarkdown(result);
    expect(md).toContain('Duration:** 245 ms');
    expect(md).toContain('Cannot Be Verified Externally');
  });

  it('does not treat generic Contact Us / support@ or prose mentioning Hindi as DPDP compliance cues', () => {
    const homeHtml = `
      <!doctype html>
      <html lang="en">
        <body>
          <main>
            <h1>Agency Site</h1>
            <p>We build websites in English, Hindi, and Tamil for clients across India. Contact us at support@agency.example for quotes and pricing details anytime.</p>
            <p>Additional body text to ensure this page is not classified as a sparse JS-rendered SPA shell when evaluated statically.</p>
            <a href="/privacy">Privacy Policy</a>
          </main>
        </body>
      </html>
    `;
    const privacyHtml = `
      <html><body><main>
        <p>We explain the purpose of collecting contact form details.</p>
        <p>Contact us at support@agency.example with questions.</p>
      </main></body></html>
    `;

    const result = analyzeWebsiteForDpdp({
      scannedUrl: 'https://agency.example/',
      finalUrl: 'https://agency.example/',
      statusCode: 200,
      html: homeHtml,
      headers: {
        'strict-transport-security': 'max-age=0',
      },
      privacyPage: {
        url: 'https://agency.example/privacy',
        fetched: true,
        statusCode: 200,
        html: privacyHtml,
      },
    });

    expect(result.suggestedAnswers.notice_languages).toBeUndefined();
    expect(result.suggestedAnswers.notice_versioned).toBeUndefined();
    const noticeCheck = result.checks.find((c) => c.id === 'notice_content_signals');
    expect(noticeCheck?.evidence.some((e) => e.includes('No Grievance Officer'))).toBe(true);
    const httpsCheck = result.checks.find((c) => c.id === 'https_and_headers');
    expect(httpsCheck?.status).toBe('warning');
    expect(httpsCheck?.evidence.some((e) => e.includes('max-age is 0'))).toBe(true);
  });

  it('flags trackers with no CMP detected as warning', () => {
    const html = `
      <html>
        <head><script src="https://connect.facebook.net/en_US/fbevents.js"></script></head>
        <body><main><p>Landing page with plenty of static copy to avoid SPA shell classification in unit tests.</p></main></body>
      </html>
    `;
    const result = analyzeWebsiteForDpdp({
      scannedUrl: 'https://ads.example/',
      finalUrl: 'https://ads.example/',
      statusCode: 200,
      html,
      headers: {},
    });
    const trackerCheck = result.checks.find((c) => c.id === 'third_party_trackers');
    expect(trackerCheck?.status).toBe('warning');
    expect(trackerCheck?.summary).toMatch(/no static CMP/i);
  });

  it('marks JS-rendered SPA shells as manual check instead of falsely failing', () => {
    const spaHtml = `
      <!doctype html>
      <html>
        <head><title>SPA</title><script src="/app.js"></script><script src="/vendor.js"></script></head>
        <body><div id="root"></div></body>
      </html>
    `;
    const result = analyzeWebsiteForDpdp({
      scannedUrl: 'https://spa.example/',
      finalUrl: 'https://spa.example/',
      statusCode: 200,
      html: spaHtml,
      headers: {},
    });

    expect(result.isJsRendered).toBe(true);
    expect(result.checks.find((c) => c.id === 'privacy_notice_link')?.status).toBe('manual');
    expect(result.checks.find((c) => c.id === 'notice_content_signals')?.status).toBe('manual');
    expect(result.checks.find((c) => c.id === 'https_and_headers')?.status).toBe('warning');
  });

  it('flags exposed PII/secrets in homepage or privacy page HTML without echoing raw values', () => {
    const fakePan = 'ABCDE1234F';
    const fakeJwt =
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U';
    const homeHtml = `<html><body><main><p>Public landing page with sufficient static copy for accurate detection testing.</p></main></body></html>`;
    const privacyHtml = `<html><body><main><p>Accidentally leaked PAN ${fakePan} and token ${fakeJwt} in privacy doc.</p></main></body></html>`;

    const result = analyzeWebsiteForDpdp({
      scannedUrl: 'http://insecure.example/',
      finalUrl: 'http://insecure.example/',
      statusCode: 200,
      html: homeHtml,
      headers: {},
      privacyPage: {
        url: 'http://insecure.example/privacy',
        fetched: true,
        statusCode: 200,
        html: privacyHtml,
      },
    });

    const piiCheck = result.checks.find((c) => c.id === 'public_pii_secret_exposure');
    expect(piiCheck?.status).toBe('warning');
    expect(JSON.stringify(result)).not.toContain(fakePan);
    expect(JSON.stringify(result)).not.toContain(fakeJwt);
    expect(exportWebsiteScanMarkdown(result)).not.toContain(fakePan);
    expect(exportWebsiteScanMarkdown(result)).not.toContain(fakeJwt);
  });
});

describe('POST /api/tools/dpdp-scan', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(isAllowedOrigin).mockReturnValue(true);
    vi.mocked(checkRateLimit).mockResolvedValue({ ok: true, retryAfter: 0 });
  });

  it('rejects disallowed origin with 403', async () => {
    vi.mocked(isAllowedOrigin).mockReturnValueOnce(false);
    const req = new Request('http://127.0.0.1:3000/api/tools/dpdp-scan', {
      method: 'POST',
      body: JSON.stringify({ url: 'https://example.com' }),
    });
    expect((await POST(req)).status).toBe(403);
  });

  it('enforces rate limiting with 429', async () => {
    vi.mocked(checkRateLimit).mockResolvedValueOnce({ ok: false, retryAfter: 42 });
    const req = new Request('http://127.0.0.1:3000/api/tools/dpdp-scan', {
      method: 'POST',
      body: JSON.stringify({ url: 'https://example.com' }),
    });
    const res = await POST(req);
    expect(res.status).toBe(429);
    expect(res.headers.get('Retry-After')).toBe('42');
  });

  it('rejects invalid / non-http URLs with 400', async () => {
    const req = new Request('http://127.0.0.1:3000/api/tools/dpdp-scan', {
      method: 'POST',
      body: JSON.stringify({ url: 'ftp://example.com/file' }),
    });
    expect((await POST(req)).status).toBe(400);
  });

  it('auto-fetches www. variant privacy policy on the same site and reports durationMs', async () => {
    vi.mocked(fetchPublicHtmlWithHeaders)
      .mockResolvedValueOnce({
        html: '<html><body><main><a href="https://www.acme.example/privacy-policy">Privacy Policy</a><p>Public site content with enough copy to evaluate static rendering accurately.</p></main></body></html>',
        finalUrl: 'https://acme.example/',
        statusCode: 200,
        headers: {
          'strict-transport-security': 'max-age=31536000',
          'x-content-type-options': 'nosniff',
        },
      })
      .mockResolvedValueOnce({
        html: '<html><body><main><p>Last updated 2027. Purpose of data collection. Withdraw consent anytime. Grievance Officer privacy@acme.example. Retention 90 days. Erasure requests supported.</p></main></body></html>',
        finalUrl: 'https://www.acme.example/privacy-policy',
        statusCode: 200,
        headers: {},
      });

    const req = new Request('http://127.0.0.1:3000/api/tools/dpdp-scan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: 'https://acme.example' }),
    });
    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    const json = (await res.json()) as {
      result: {
        privacyPageFetched: boolean;
        durationMs: number;
        suggestedAnswers: Record<string, boolean>;
      };
    };
    expect(json.result.privacyPageFetched).toBe(true);
    expect(typeof json.result.durationMs).toBe('number');
    expect(json.result.suggestedAnswers.notice_versioned).toBe(true);
    expect(json.result.suggestedAnswers.retention_and_holds).toBe(true);
    expect(json.result.suggestedAnswers.rights_erasure_receipts).toBe(true);
    expect(fetchPublicHtmlWithHeaders).toHaveBeenCalledTimes(2);
  });
});
