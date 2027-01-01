import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildPasswordResetEmailContent } from '@/lib/email/passwordResetTemplate';

const mocks = vi.hoisted(() => ({
  sendMail: vi.fn().mockResolvedValue({ messageId: 'reset-1' }),
  generatePasswordResetLink: vi.fn(),
}));

vi.mock('@/lib/email/mailer', async () => {
  const actual = await vi.importActual<typeof import('@/lib/email/mailer')>('@/lib/email/mailer');
  return {
    ...actual,
    getEmailTransporter: () => ({ sendMail: mocks.sendMail }),
    getGmailTransporter: () => ({ sendMail: mocks.sendMail }),
    resolveInlineLogo: () => ({
      logoSrc: 'cid:astras-logo',
      attachments: [
        {
          filename: 'astras-ai-logo.png',
          path: '/tmp/logo.png',
          cid: 'astras-logo',
          contentDisposition: 'inline',
        },
      ],
    }),
  };
});

vi.mock('@/lib/firebase/admin', () => ({
  getAdminAuth: () => ({ generatePasswordResetLink: mocks.generatePasswordResetLink }),
}));

vi.mock('@/lib/security/rateLimit', () => ({
  checkRateLimit: vi.fn().mockResolvedValue({ ok: true, retryAfter: 0 }),
}));

import { POST } from '@/app/api/auth/password-reset/route';
import { buildResetActionUrl, resolveSmtpConfig } from '@/lib/email/mailer';

function makeReq(email: string) {
  return new Request('https://astrasai.in/api/auth/password-reset', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', origin: 'https://astrasai.in' },
    body: JSON.stringify({ email }),
  });
}

describe('Branded password-reset email route, SMTP config & template', () => {
  const prevUser = process.env.EMAIL_USER;
  const prevPass = process.env.EMAIL_PASS;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.EMAIL_USER = 'services@astrasai.in';
    process.env.EMAIL_PASS = 'fake-app-password';
  });

  afterEach(() => {
    process.env.EMAIL_USER = prevUser;
    process.env.EMAIL_PASS = prevPass;
  });

  it('resolves Zoho SMTP defaults for @astrasai.in and honours explicit env overrides', () => {
    expect(resolveSmtpConfig('services@astrasai.in', {})).toEqual({
      host: 'smtp.zoho.in',
      port: 465,
      secure: true,
    });
    expect(resolveSmtpConfig('legacy@gmail.com', {})).toEqual({
      host: 'smtp.gmail.com',
      port: 587,
      secure: false,
    });
    expect(
      resolveSmtpConfig('services@astrasai.in', {
        EMAIL_HOST: 'smtppro.zoho.in',
        EMAIL_PORT: '587',
        EMAIL_SECURE: 'false',
      })
    ).toEqual({
      host: 'smtppro.zoho.in',
      port: 587,
      secure: false,
    });
  });

  it('rewrites Firebase action links to our own origin /reset-password safely', () => {
    const rewritten = buildResetActionUrl(
      'https://astras-ai-main.firebaseapp.com/__/auth/action?mode=resetPassword&oobCode=xyz123&lang=en',
      'https://astrasai.in/api/auth/password-reset'
    );
    expect(rewritten).toBe('https://astrasai.in/reset-password?oobCode=xyz123&lang=en');

    const fallback = buildResetActionUrl(
      'https://astras-ai-main.firebaseapp.com/__/auth/action?mode=resetPassword',
      'https://astrasai.in/api/auth/password-reset'
    );
    expect(fallback).toBe(
      'https://astras-ai-main.firebaseapp.com/__/auth/action?mode=resetPassword'
    );
  });

  it('renders Aurora Porcelain reset HTML with inline logo and blocks non-https links', () => {
    const content = buildPasswordResetEmailContent({
      email: 'user<script>@example.com',
      resetLink: 'javascript:alert(1)',
      logoSrc: 'cid:astras-logo',
    });
    expect(content.html).toContain('cid:astras-logo');
    expect(content.html).toContain('#07212B');
    expect(content.html).toContain('#0C7C92');
    expect(content.html).not.toContain('javascript:');
    expect(content.html).not.toContain('<script>');
    expect(content.html).toContain('https://astrasai.in/login');
  });

  it('sends branded reset email with same-domain link, replyTo, and inline logo', async () => {
    mocks.generatePasswordResetLink.mockResolvedValueOnce(
      'https://astras-ai-staging.firebaseapp.com/__/auth/action?mode=resetPassword&oobCode=abc'
    );
    const res = await POST(makeReq('User@Example.com'));
    expect(res!.status).toBe(200);
    expect(mocks.sendMail).toHaveBeenCalledTimes(1);
    const sent = mocks.sendMail.mock.calls[0][0] as {
      from: string;
      to: string;
      replyTo: string;
      html: string;
      attachments: Array<{ cid: string }>;
    };
    expect(sent.from).toBe('"Astras AI" <services@astrasai.in>');
    expect(sent.replyTo).toBe('services@astrasai.in');
    expect(sent.to).toBe('user@example.com');
    expect(sent.html).toContain('https://astrasai.in/reset-password?oobCode=abc');
    expect(sent.html).not.toContain('firebaseapp.com');
    expect(sent.attachments[0].cid).toBe('astras-logo');
  });

  it('returns identical generic 200 for unknown email (prevents enumeration)', async () => {
    mocks.generatePasswordResetLink.mockRejectedValueOnce({ code: 'auth/user-not-found' });
    const res = await POST(makeReq('missing@example.com'));
    expect(res!.status).toBe(200);
    expect(mocks.sendMail).not.toHaveBeenCalled();
  });

  it('returns 503 with fallback flag when SMTP credentials are missing', async () => {
    delete process.env.EMAIL_USER;
    const res = await POST(makeReq('user@example.com'));
    expect(res!.status).toBe(503);
    expect(((await res!.json()) as { fallback: boolean }).fallback).toBe(true);
  });
});
