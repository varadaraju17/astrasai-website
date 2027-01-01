import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildPasswordResetEmailContent } from '@/lib/email/passwordResetTemplate';

const mocks = vi.hoisted(() => ({
  sendMail: vi.fn().mockResolvedValue({ messageId: 'reset-1' }),
  generatePasswordResetLink: vi.fn(),
}));

vi.mock('@/lib/email/mailer', () => ({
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
}));

vi.mock('@/lib/firebase/admin', () => ({
  getAdminAuth: () => ({ generatePasswordResetLink: mocks.generatePasswordResetLink }),
}));

vi.mock('@/lib/security/rateLimit', () => ({
  checkRateLimit: vi.fn().mockResolvedValue({ ok: true, retryAfter: 0 }),
}));

import { POST } from '@/app/api/auth/password-reset/route';

function makeReq(email: string) {
  return new Request('https://astrasai.in/api/auth/password-reset', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', origin: 'https://astrasai.in' },
    body: JSON.stringify({ email }),
  });
}

describe('Branded password-reset email route & template', () => {
  const prevUser = process.env.EMAIL_USER;
  const prevPass = process.env.EMAIL_PASS;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.EMAIL_USER = 'astrasai@test.local';
    process.env.EMAIL_PASS = 'fake-app-password';
  });

  afterEach(() => {
    process.env.EMAIL_USER = prevUser;
    process.env.EMAIL_PASS = prevPass;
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

  it('sends branded reset email with inline Astras AI logo for existing account', async () => {
    mocks.generatePasswordResetLink.mockResolvedValueOnce(
      'https://astras-ai-staging.firebaseapp.com/__/auth/action?mode=resetPassword&oobCode=abc'
    );
    const res = await POST(makeReq('User@Example.com'));
    expect(res!.status).toBe(200);
    expect(mocks.sendMail).toHaveBeenCalledTimes(1);
    const sent = mocks.sendMail.mock.calls[0][0] as {
      from: string;
      to: string;
      html: string;
      attachments: Array<{ cid: string }>;
    };
    expect(sent.from).toBe('"Astras AI" <astrasai@test.local>');
    expect(sent.to).toBe('user@example.com');
    expect(sent.html).toContain('Reset Password');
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
