import fs from 'node:fs';
import path from 'node:path';
import nodemailer, { type Transporter } from 'nodemailer';
import { DEFAULT_EMAIL_LOGO_URL, EMAIL_LOGO_CID } from '@/lib/email/contactTemplate';

let cachedTransporter: { user: string; pass: string; transporter: Transporter } | null = null;

export function getGmailTransporter(user: string, pass: string): Transporter {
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

export function resolveInlineLogo(): {
  logoSrc: string;
  attachments?: Array<{
    filename: string;
    path: string;
    cid: string;
    contentDisposition: 'inline';
  }>;
} {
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
