import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildContactEmailContent } from '@/lib/email/contactTemplate';

const mocks = vi.hoisted(() => ({
  sendMail: vi.fn().mockResolvedValue({ messageId: 'msg-1', accepted: ['inbox@example.com'] }),
}));

vi.mock('nodemailer', () => ({
  default: {
    createTransport: () => ({ sendMail: mocks.sendMail }),
  },
}));

vi.mock('@/lib/security/rateLimit', () => ({
  checkRateLimit: vi.fn().mockResolvedValue({ ok: true, retryAfter: 0 }),
  getUtcDayBucket: () => '2027-01-01',
  secondsUntilUtcMidnight: () => 3600,
}));

import { POST } from '@/app/api/contact/route';

describe('Contact email template & EMAIL_TO routing', () => {
  const prevEnv = {
    EMAIL_USER: process.env.EMAIL_USER,
    EMAIL_PASS: process.env.EMAIL_PASS,
    EMAIL_TO: process.env.EMAIL_TO,
  };

  beforeEach(() => {
    mocks.sendMail.mockClear();
  });

  afterEach(() => {
    process.env.EMAIL_USER = prevEnv.EMAIL_USER;
    process.env.EMAIL_PASS = prevEnv.EMAIL_PASS;
    if (prevEnv.EMAIL_TO === undefined) delete process.env.EMAIL_TO;
    else process.env.EMAIL_TO = prevEnv.EMAIL_TO;
  });

  it('renders branded Aurora Porcelain HTML + plain text and escapes XSS / header injection', () => {
    const content = buildContactEmailContent({
      name: 'Alice\r\nBcc: evil@example.com',
      email: 'alice@example.com',
      phone: '+91 98765 43210',
      company: 'Acme & Co <Inc>',
      service: 'AI Agents\nInjected',
      message: 'Need help with <script>alert("xss")</script>\nSecond line.',
      requestId: 'req-abc-123',
      submittedAt: new Date('2027-01-01T09:30:00.000Z'),
    });

    expect(content.subject).not.toMatch(/[\r\n]/);
    expect(content.subject).toBe('New Inquiry — AI Agents Injected (Alice Bcc: evil@example.com)');
    expect(content.replyTo).toBe('alice@example.com');

    expect(content.html).toContain('#EFF5F7');
    expect(content.html).toContain('#07212B');
    expect(content.html).toContain('#0C7C92');
    expect(content.html).toContain('role="presentation"');
    expect(content.html).toContain('alt="Astras AI"');
    expect(content.html).toContain('Reply to ');
    expect(content.html).toContain('Open Admin');
    expect(content.html).toContain('req-abc-123');
    expect(content.html).not.toContain('<script>');
    expect(content.html).toContain('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;');
    expect(content.html).toContain('Acme &amp; Co &lt;Inc&gt;');

    expect(content.text).toContain('ASTRAS AI — NEW WEBSITE INQUIRY');
    expect(content.text).toContain('Second line.');
  });

  it('neutralizes malformed email inside mailto CTA button', () => {
    const content = buildContactEmailContent({
      name: 'Bob',
      email: 'javascript:alert(1)',
      service: 'Web',
      message: 'Hello',
    });
    expect(content.html).toContain('href="#"');
    expect(content.html).not.toContain('href="mailto:javascript');
  });

  it('uses EMAIL_TO override when set and formats From display name in POST /api/contact', async () => {
    process.env.EMAIL_USER = 'sender@astrasai.test';
    process.env.EMAIL_PASS = 'fake-app-password';
    process.env.EMAIL_TO = 'inbox@astrasai.test';

    const req = new Request('https://astrasai.in/api/contact', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        origin: 'https://astrasai.in',
      },
      body: JSON.stringify({
        name: 'Priya',
        email: 'priya@example.com',
        service: 'AI Agents',
        message: 'We want to automate customer support.',
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(mocks.sendMail).toHaveBeenCalledTimes(1);
    const mail = mocks.sendMail.mock.calls[0][0] as {
      from: string;
      to: string;
      replyTo: string;
      subject: string;
      html: string;
      text: string;
      attachments?: Array<{ cid: string; contentDisposition: string }>;
    };
    expect(mail.from).toBe('"Astras AI Website" <sender@astrasai.test>');
    expect(mail.to).toBe('inbox@astrasai.test');
    expect(mail.replyTo).toBe('priya@example.com');
    expect(mail.html).toContain('Astras <span style="color:#18C4D8;">AI</span>');
    expect(mail.html).toContain('src="cid:astras-logo"');
    expect(mail.attachments?.[0]?.cid).toBe('astras-logo');
    expect(mail.attachments?.[0]?.contentDisposition).toBe('inline');
  });

  it('falls back to varada883@gmail.com when EMAIL_TO is unset', async () => {
    process.env.EMAIL_USER = 'only@astrasai.test';
    process.env.EMAIL_PASS = 'fake-app-password';
    delete process.env.EMAIL_TO;

    const req = new Request('https://astrasai.in/api/contact', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        origin: 'https://astrasai.in',
      },
      body: JSON.stringify({
        name: 'Rohan',
        email: 'rohan@example.com',
        service: 'AI Website',
        message: 'Interested in a quote.',
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    const mail = mocks.sendMail.mock.calls[0][0] as { from: string; to: string };
    expect(mail.to).toBe('varada883@gmail.com');
  });
});
