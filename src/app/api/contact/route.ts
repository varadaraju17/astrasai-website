import * as Sentry from '@sentry/nextjs';
import { NextResponse } from 'next/server';
import nodemailer, { type Transporter } from 'nodemailer';
import {
  forbiddenOriginResponse,
  getClientIp,
  getRequestId,
  isAllowedOrigin,
  payloadTooLargeResponse,
  rateLimitedResponse,
  readJsonWithLimit,
} from '@/lib/security/http';
import {
  checkRateLimit,
  getUtcDayBucket,
  secondsUntilUtcMidnight,
} from '@/lib/security/rateLimit';
import { contactRequestSchema } from '@/lib/security/schemas';

export const runtime = 'nodejs';
const MAX_BODY_BYTES = 32 * 1024;
const GLOBAL_DAILY_CONTACT_CAP = 100;

let cachedTransporter: { user: string; pass: string; transporter: Transporter } | null = null;

function getTransporter(user: string, pass: string): Transporter {
  if (cachedTransporter && cachedTransporter.user === user && cachedTransporter.pass === pass) {
    return cachedTransporter.transporter;
  }
  const transporter = nodemailer.createTransport({
    host: 'smtp.gmail.com',
    port: 587,
    secure: false,
    requireTLS: true,
    pool: true,
    maxConnections: 3,
    maxMessages: 50,
    auth: { user, pass },
  });
  cachedTransporter = { user, pass, transporter };
  return transporter;
}

function withRequestId(res: NextResponse, requestId: string): NextResponse {
  res.headers.set('X-Request-Id', requestId);
  return res;
}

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
      return withRequestId(forbiddenOriginResponse(), requestId);
    }

    const limit = await checkRateLimit('contact', getClientIp(request), 5, 600);
    if (!limit.ok) {
      return withRequestId(
        rateLimitedResponse('Too many requests. Please try again later.', limit.retryAfter),
        requestId
      );
    }

    const bodyResult = await readJsonWithLimit(request, MAX_BODY_BYTES);
    if (!bodyResult.ok) {
      return withRequestId(
        bodyResult.reason === 'too_large'
          ? payloadTooLargeResponse()
          : NextResponse.json({ error: 'Invalid request payload.' }, { status: 400 }),
        requestId
      );
    }
    const rawBody = bodyResult.data;
    if (!rawBody || typeof rawBody !== 'object') {
      return withRequestId(
        NextResponse.json({ error: 'Invalid request payload.' }, { status: 400 }),
        requestId
      );
    }

    // Silent honeypot drop before schema validation
    const website = (rawBody as { website?: unknown }).website;
    if (typeof website === 'string' && website.trim()) {
      return withRequestId(NextResponse.json({ success: true }), requestId);
    }

    const parsed = contactRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      const firstMsg = parsed.error.issues[0]?.message || 'Please check your form details.';
      return withRequestId(NextResponse.json({ error: firstMsg }, { status: 400 }), requestId);
    }

    const emailUser = process.env.EMAIL_USER;
    const emailPass = process.env.EMAIL_PASS;
    if (!emailUser || !emailPass) {
      return withRequestId(
        NextResponse.json(
          { error: 'Contact email service is not configured yet.' },
          { status: 503 }
        ),
        requestId
      );
    }

    const globalLimit = await checkRateLimit(
      'contact-global',
      getUtcDayBucket(),
      GLOBAL_DAILY_CONTACT_CAP,
      secondsUntilUtcMidnight()
    );
    if (!globalLimit.ok) {
      return withRequestId(
        rateLimitedResponse(
          'Daily contact submission limit reached. Please email services@astrasai.in directly.',
          globalLimit.retryAfter
        ),
        requestId
      );
    }

    const { name, email, phone, companyName, company, service, message } = parsed.data;
    const org = companyName || company || '';
    const safeSubject = service.replace(/[\r\n]/g, ' ');
    const transporter = getTransporter(emailUser, emailPass);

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

    return withRequestId(NextResponse.json({ success: true }), requestId);
  } catch (error) {
    Sentry.captureException(error);
    console.error('Contact send error:', error instanceof Error ? error.message : 'Unknown error');
    return withRequestId(
      NextResponse.json(
        { error: 'Unable to send your message right now. Please try again later.' },
        { status: 500 }
      ),
      requestId
    );
  }
}
