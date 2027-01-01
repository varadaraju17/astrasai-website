import * as Sentry from '@sentry/nextjs';
import { NextResponse } from 'next/server';
import { buildContactEmailContent } from '@/lib/email/contactTemplate';
import { getEmailTransporter, resolveInlineLogo } from '@/lib/email/mailer';
import {
  forbiddenOriginResponse,
  getClientIp,
  getRequestId,
  isAllowedOrigin,
  payloadTooLargeResponse,
  rateLimitedResponse,
  readJsonWithLimit,
} from '@/lib/security/http';
import { checkRateLimit, getUtcDayBucket, secondsUntilUtcMidnight } from '@/lib/security/rateLimit';
import { contactRequestSchema } from '@/lib/security/schemas';

export const runtime = 'nodejs';
const MAX_BODY_BYTES = 32 * 1024;
const GLOBAL_DAILY_CONTACT_CAP = 100;
const DEFAULT_CONTACT_RECIPIENT = 'varada883@gmail.com';

function withRequestId(res: NextResponse, requestId: string): NextResponse {
  res.headers.set('X-Request-Id', requestId);
  return res;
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
    const recipient = (process.env.EMAIL_TO?.trim() || DEFAULT_CONTACT_RECIPIENT).trim();
    const { logoSrc, attachments } = resolveInlineLogo();
    const content = buildContactEmailContent({
      name,
      email,
      phone,
      company: org,
      service,
      message,
      requestId,
      logoSrc,
    });
    const transporter = getEmailTransporter(emailUser, emailPass);
    const subject =
      process.env.VERCEL_ENV === 'preview' ? `[Staging] ${content.subject}` : content.subject;

    await transporter.sendMail({
      from: `"Astras AI Website" <${emailUser}>`,
      to: recipient,
      replyTo: content.replyTo,
      subject,
      text: content.text,
      html: content.html,
      ...(attachments ? { attachments } : {}),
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
