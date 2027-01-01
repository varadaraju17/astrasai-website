import fs from 'node:fs';
import path from 'node:path';
import nodemailer, { type Transporter } from 'nodemailer';
import { DEFAULT_EMAIL_LOGO_URL, EMAIL_LOGO_CID } from '@/lib/email/contactTemplate';

export interface SmtpConfig {
  host: string;
  port: number;
  secure: boolean;
}

let cachedTransporter: { key: string; transporter: Transporter } | null = null;

function parseBooleanEnv(raw: string | undefined): boolean | undefined {
  const val = raw?.trim().toLowerCase();
  if (val === 'true' || val === '1' || val === 'yes') return true;
  if (val === 'false' || val === '0' || val === 'no') return false;
  return undefined;
}

/**
 * Resolves outgoing SMTP config from env vars:
 * - Uses EMAIL_HOST / EMAIL_PORT / EMAIL_SECURE when explicitly set (e.g. smtp.zoho.in / smtppro.zoho.in).
 * - Defaults @astrasai.in mailboxes to Zoho India SMTP (smtp.zoho.in:465 SSL).
 * - Falls back to Gmail SMTP (smtp.gmail.com:587 STARTTLS) for legacy @gmail.com senders.
 */
export function resolveSmtpConfig(
  user: string,
  env: Record<string, string | undefined> = process.env
): SmtpConfig {
  const explicitHost = env.EMAIL_HOST?.trim();
  const isDomainSender = user.trim().toLowerCase().endsWith('@astrasai.in');
  const host = explicitHost || (isDomainSender ? 'smtp.zoho.in' : 'smtp.gmail.com');

  const rawPort = env.EMAIL_PORT?.trim();
  const parsedPort = rawPort ? Number.parseInt(rawPort, 10) : NaN;
  const port =
    Number.isInteger(parsedPort) && parsedPort > 0 && parsedPort <= 65535
      ? parsedPort
      : host.includes('zoho')
        ? 465
        : 587;

  const explicitSecure = parseBooleanEnv(env.EMAIL_SECURE);
  const secure = explicitSecure ?? port === 465;

  return { host, port, secure };
}

export function getEmailTransporter(
  user: string,
  pass: string,
  env: Record<string, string | undefined> = process.env
): Transporter {
  const smtp = resolveSmtpConfig(user, env);
  const cacheKey = `${smtp.host}|${smtp.port}|${smtp.secure}|${user}|${pass}`;
  if (cachedTransporter && cachedTransporter.key === cacheKey) {
    return cachedTransporter.transporter;
  }
  const transporter = nodemailer.createTransport({
    host: smtp.host,
    port: smtp.port,
    secure: smtp.secure,
    ...(smtp.secure ? {} : { requireTLS: true }),
    pool: true,
    maxConnections: 3,
    maxMessages: 50,
    auth: { user, pass },
  });
  cachedTransporter = { key: cacheKey, transporter };
  return transporter;
}

/** @deprecated Prefer getEmailTransporter(). Kept for existing imports. */
export const getGmailTransporter = getEmailTransporter;

/**
 * Uses EMAIL_LOGO_URL (HTTPS only) when configured to avoid binary attachments,
 * or falls back to inline CID logo from public/icons/icon-192.png.
 */
export function resolveInlineLogo(env: Record<string, string | undefined> = process.env): {
  logoSrc: string;
  attachments?: Array<{
    filename: string;
    path: string;
    cid: string;
    contentDisposition: 'inline';
  }>;
} {
  const explicitLogoUrl = env.EMAIL_LOGO_URL?.trim();
  if (explicitLogoUrl && /^https:\/\/[^\s"'<>]+$/i.test(explicitLogoUrl)) {
    return { logoSrc: explicitLogoUrl };
  }

  const logoPath = path.join(process.cwd(), 'public', 'icons', 'icon-192.png');
  if (fs.existsSync(logoPath)) {
    return {
      logoSrc: `cid:${EMAIL_LOGO_CID}`,
      attachments: [
        {
          filename: 'astras-ai-logo.png',
          path: logoPath,
          cid: EMAIL_LOGO_CID,
          contentDisposition: 'inline',
        },
      ],
    };
  }
  return { logoSrc: DEFAULT_EMAIL_LOGO_URL };
}

/**
 * Rewrites a Firebase Admin action link (firebaseapp.com/__/auth/action) onto our
 * own verified origin (/reset-password?oobCode=...) to avoid 3-domain spam signals.
 * Falls back cleanly to the original Firebase link if parsing fails.
 */
export function buildResetActionUrl(firebaseLink: string, requestUrl: string): string {
  try {
    const parsedFirebase = new URL(firebaseLink);
    const oobCode = parsedFirebase.searchParams.get('oobCode')?.trim();
    if (!oobCode) return firebaseLink;

    const reqOrigin = new URL(requestUrl);
    if (
      reqOrigin.protocol !== 'https:' &&
      reqOrigin.hostname !== 'localhost' &&
      reqOrigin.hostname !== '127.0.0.1'
    ) {
      return firebaseLink;
    }

    const customUrl = new URL('/reset-password', reqOrigin.origin);
    customUrl.searchParams.set('oobCode', oobCode);
    const lang = parsedFirebase.searchParams.get('lang')?.trim();
    if (lang && /^[a-z]{2}(?:-[a-zA-Z]{2})?$/.test(lang)) {
      customUrl.searchParams.set('lang', lang);
    }
    return customUrl.toString();
  } catch {
    return firebaseLink;
  }
}
