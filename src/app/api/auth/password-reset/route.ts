import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { buildResetActionUrl, getEmailTransporter, resolveInlineLogo } from '@/lib/email/mailer';
import { buildPasswordResetEmailContent } from '@/lib/email/passwordResetTemplate';
import { getAdminAuth } from '@/lib/firebase/admin';
import {
  forbiddenOriginResponse,
  getClientIp,
  isAllowedOrigin,
  payloadTooLargeResponse,
  rateLimitedResponse,
  readJsonWithLimit,
} from '@/lib/security/http';
import { checkRateLimit } from '@/lib/security/rateLimit';

export const runtime = 'nodejs';

const resetRequestSchema = z.object({
  email: z.string().trim().email().max(160),
});

const GENERIC_OK_MESSAGE =
  'If an account exists for this email, we sent a password reset link. Check your inbox and spam folder.';

/**
 * Branded server-side password-reset endpoint (₹0 via Gmail SMTP + Firebase Admin link).
 * Avoids Firebase Console template lockouts on Spark/new projects while keeping strict
 * origin checks, rate limits, and zero email enumeration.
 */
export async function POST(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();

  const body = await readJsonWithLimit(req, 2048);
  if (!body.ok) {
    return body.reason === 'too_large'
      ? payloadTooLargeResponse()
      : NextResponse.json({ error: 'Invalid request payload.' }, { status: 400 });
  }

  const parsed = resetRequestSchema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Enter a valid email address.' }, { status: 400 });
  }

  const ipLimit = await checkRateLimit('pwd-reset-ip', getClientIp(req), 5, 900, req.signal, {
    failClosed: true,
  });
  if (!ipLimit.ok) {
    return rateLimitedResponse(
      'Too many password reset requests. Please try again later.',
      ipLimit.retryAfter
    );
  }

  const email = parsed.data.email.toLowerCase();
  const emailHash = crypto.createHash('sha256').update(email).digest('hex').slice(0, 24);
  const emailLimit = await checkRateLimit('pwd-reset-email', emailHash, 3, 900, req.signal, {
    failClosed: true,
  });
  if (!emailLimit.ok) {
    return rateLimitedResponse(
      'Too many password reset requests for this address. Please wait before retrying.',
      emailLimit.retryAfter
    );
  }

  const emailUser = process.env.EMAIL_USER?.trim() || '';
  const emailPass = process.env.EMAIL_PASS?.trim() || '';
  const adminAuth = getAdminAuth();
  if (!emailUser || !emailPass || !adminAuth) {
    return NextResponse.json(
      { error: 'Branded reset email service unavailable.', fallback: true },
      { status: 503 }
    );
  }

  try {
    const firebaseLink = await adminAuth.generatePasswordResetLink(email);
    const resetLink = buildResetActionUrl(firebaseLink, req.url);
    const { logoSrc, attachments } = resolveInlineLogo();
    const content = buildPasswordResetEmailContent({ email, resetLink, logoSrc });
    const transporter = getEmailTransporter(emailUser, emailPass);

    await transporter.sendMail({
      from: `"Astras AI" <${emailUser}>`,
      to: email,
      replyTo: emailUser,
      subject: content.subject,
      text: content.text,
      html: content.html,
      ...(attachments ? { attachments } : {}),
    });
  } catch (err) {
    const code = (err as { code?: string })?.code ?? '';
    // Never reveal whether an email exists in Firebase Auth.
    if (code === 'auth/user-not-found') {
      return NextResponse.json({ ok: true, message: GENERIC_OK_MESSAGE });
    }
    return NextResponse.json(
      { error: 'Unable to send reset email right now.', fallback: true },
      { status: 503 }
    );
  }

  return NextResponse.json({ ok: true, message: GENERIC_OK_MESSAGE });
}
