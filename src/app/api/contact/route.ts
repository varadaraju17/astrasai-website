import * as Sentry from '@sentry/nextjs';
import { NextResponse } from 'next/server';
import nodemailer from 'nodemailer';
import {
  forbiddenOriginResponse,
  getClientIp,
  getRequestId,
  isAllowedOrigin,
  payloadTooLargeResponse,
  rateLimitedResponse,
  readJsonWithLimit,
} from '@/lib/security/http';
import { checkRateLimit } from '@/lib/security/rateLimit';
import { contactRequestSchema } from '@/lib/security/schemas';

export const runtime = 'nodejs';
const MAX_BODY_BYTES = 32 * 1024;

function escapeHtml(input: string): string {
  return input
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export async function POST(request: Request) {
  const requestId = getRequestId(request);
  try {
    if (!isAllowedOrigin(request)) {
      const res = forbiddenOriginResponse();
      res.headers.set('X-Request-Id', requestId);
      return res;
    }

    const limit = await checkRateLimit('contact', getClientIp(request), 5, 600);
    if (!limit.ok) {
      const res = rateLimitedResponse(
        'Too many requests. Please try again later.',
        limit.retryAfter
      );
      res.headers.set('X-Request-Id', requestId);
      return res;
    }

    const bodyResult = await readJsonWithLimit(request, MAX_BODY_BYTES);
    if (!bodyResult.ok) {
      const res =
        bodyResult.reason === 'too_large'
          ? payloadTooLargeResponse()
          : NextResponse.json({ error: 'Invalid request payload.' }, { status: 400 });
      res.headers.set('X-Request-Id', requestId);
      return res;
    }
    const rawBody = bodyResult.data;
    if (!rawBody || typeof rawBody !== 'object') {
      return NextResponse.json({ error: 'Invalid request payload.' }, { status: 400 });
    }

    // Silent honeypot drop before schema validation
    const website = (rawBody as { website?: unknown }).website;
    if (typeof website === 'string' && website.trim()) {
      return NextResponse.json({ success: true });
    }

    const parsed = contactRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      const firstMsg = parsed.error.issues[0]?.message || 'Please check your form details.';
      return NextResponse.json({ error: firstMsg }, { status: 400 });
    }

    const emailUser = process.env.EMAIL_USER;
    const emailPass = process.env.EMAIL_PASS;
    if (!emailUser || !emailPass) {
      return NextResponse.json(
        { error: 'Contact email service is not configured yet.' },
        { status: 503 }
      );
    }

    const { name, email, phone, companyName, company, service, message } = parsed.data;
    const org = companyName || company || '';
    const safeSubject = service.replace(/[\r\n]/g, ' ');

    const transporter = nodemailer.createTransport({
      host: 'smtp.gmail.com',
      port: 587,
      secure: false,
      auth: { user: emailUser, pass: emailPass },
    });

    await transporter.sendMail({
      from: emailUser,
      to: emailUser,
      replyTo: email,
      subject: `New Inquiry — ${safeSubject} (${name.replace(/[\r\n]/g, ' ')})`,
      text: [
        `Name: ${name}`,
        `Email: ${email}`,
        phone ? `Phone: ${phone}` : null,
        org ? `Company: ${org}` : null,
        `Service: ${safeSubject}`,
        '',
        'Message:',
        message,
      ]
        .filter((line) => line !== null)
        .join('\n'),
      html: `
        <div style="font-family: Inter, system-ui, sans-serif; line-height: 1.6; color: #0f172a;">
          <h3 style="margin: 0 0 12px;">New Contact Form Submission</h3>
          <p><strong>Name:</strong> ${escapeHtml(name)}</p>
          <p><strong>Email:</strong> ${escapeHtml(email)}</p>
          ${phone ? `<p><strong>Phone:</strong> ${escapeHtml(phone)}</p>` : ''}
          ${org ? `<p><strong>Company:</strong> ${escapeHtml(org)}</p>` : ''}
          <p><strong>Service:</strong> ${escapeHtml(safeSubject)}</p>
          <p><strong>Message:</strong><br/>${escapeHtml(message).replaceAll('\n', '<br/>')}</p>
        </div>
      `,
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    Sentry.captureException(error);
    console.error('Contact send error:', error instanceof Error ? error.message : 'Unknown error');
    return NextResponse.json(
      { error: 'Unable to send your message right now. Please try again later.' },
      { status: 500 }
    );
  }
}
