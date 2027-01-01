import {
  DEFAULT_EMAIL_LOGO_URL,
  EMAIL_LOGO_CID,
  escapeHtml,
  sanitizeHeaderValue,
} from '@/lib/email/contactTemplate';

const FONT_STACK =
  "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Helvetica,Arial,sans-serif";

function safeResetHref(url: string): string {
  const trimmed = url.trim();
  if (/^https:\/\/[^\s"'<>]+$/i.test(trimmed)) return trimmed;
  return 'https://astrasai.in/login';
}

function safeLogoSrc(logoSrc?: string): string {
  const candidate = (logoSrc ?? DEFAULT_EMAIL_LOGO_URL).trim();
  if (candidate === `cid:${EMAIL_LOGO_CID}`) return candidate;
  if (/^https:\/\/[^\s"'<>]+$/i.test(candidate)) return candidate;
  return DEFAULT_EMAIL_LOGO_URL;
}

/**
 * Builds a branded Aurora Porcelain password-reset email (HTML + plain-text fallback)
 * matching the executive contact inquiry template, with strict escaping and https-only links.
 */
export function buildPasswordResetEmailContent(params: {
  email: string;
  resetLink: string;
  logoSrc?: string;
}): { subject: string; text: string; html: string } {
  const safeEmail = sanitizeHeaderValue(params.email, 254);
  const href = safeResetHref(params.resetLink);
  const logoSrc = safeLogoSrc(params.logoSrc);
  const subject = 'Reset your Astras AI password';
  const preheader = 'Use this secure one-time link to reset your Astras AI password.';

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <meta name="color-scheme" content="light" />
  <meta name="supported-color-schemes" content="light" />
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:#EFF5F7;-webkit-text-size-adjust:100%;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">${escapeHtml(preheader)}&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#EFF5F7;padding:32px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="560" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:560px;background-color:#FFFFFF;border-radius:18px;overflow:hidden;border:1px solid #D5E4E9;box-shadow:0 12px 32px rgba(7,33,43,0.08);">
          <tr>
            <td style="background-color:#07212B;padding:20px 28px;border-bottom:3px solid #18C4D8;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td width="46" valign="middle" style="padding-right:12px;">
                    <img src="${escapeHtml(logoSrc)}" alt="Astras AI" width="42" height="42" style="display:block;width:42px;height:42px;border-radius:999px;border:1px solid #18C4D8;background-color:#07212B;object-fit:cover;" />
                  </td>
                  <td valign="middle">
                    <div style="font-family:${FONT_STACK};font-size:19px;font-weight:700;letter-spacing:-0.01em;line-height:1.2;color:#FFFFFF;">
                      Astras <span style="color:#18C4D8;">AI</span>
                    </div>
                    <div style="font-family:${FONT_STACK};font-size:11.5px;color:#B4CED7;margin-top:2px;">
                      Account Security
                    </div>
                  </td>
                  <td align="right" valign="middle">
                    <span style="display:inline-block;padding:5px 11px;border-radius:999px;background-color:#103442;border:1px solid #1E5A6E;font-family:${FONT_STACK};font-size:10.5px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#67E8F9;white-space:nowrap;">
                      Password Reset
                    </span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <tr>
            <td style="padding:30px 28px 12px;">
              <h1 style="margin:0 0 10px;font-family:${FONT_STACK};font-size:23px;line-height:1.25;font-weight:700;color:#07212B;">
                Reset your password
              </h1>
              <p style="margin:0 0 14px;font-family:${FONT_STACK};font-size:14.5px;line-height:1.65;color:#334E59;">
                We received a request to reset the password for your Astras AI account associated with <strong style="color:#07212B;">${escapeHtml(safeEmail)}</strong>.
              </p>
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:22px 0 24px;">
                <tr>
                  <td>
                    <a href="${escapeHtml(href)}" style="display:inline-block;padding:13px 26px;border-radius:10px;background-color:#0C7C92;color:#FFFFFF;font-family:${FONT_STACK};font-size:14.5px;font-weight:600;text-decoration:none;border:1px solid #0C7C92;">
                      Reset Password &rarr;
                    </a>
                  </td>
                </tr>
              </table>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-left:4px solid #0C7C92;background-color:#F4F9FA;border-radius:0 10px 10px 0;">
                <tr>
                  <td style="padding:13px 16px;font-family:${FONT_STACK};font-size:12.5px;line-height:1.6;color:#4A6B78;">
                    <strong style="color:#07212B;">Security notice:</strong> This link is single-use and expires automatically. If you didn&apos;t request a password reset, you can safely ignore this email — your password will not change.
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <tr>
            <td style="padding:14px 28px 24px;font-family:${FONT_STACK};font-size:11.5px;line-height:1.6;color:#5F7E8B;">
              Button not working? Copy and paste this link into your browser:<br />
              <a href="${escapeHtml(href)}" style="color:#0C7C92;word-break:break-all;text-decoration:none;">${escapeHtml(href)}</a>
            </td>
          </tr>

          <tr>
            <td style="background-color:#F4F9FA;padding:16px 28px;border-top:1px solid #E2ECEF;font-family:${FONT_STACK};font-size:11.5px;line-height:1.6;color:#4A6B78;">
              <strong style="color:#07212B;">Astras AI</strong> &middot; Bengaluru, India &middot;
              <a href="https://astrasai.in" style="color:#0C7C92;text-decoration:none;">astrasai.in</a>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const text = [
    'ASTRAS AI — PASSWORD RESET',
    '==========================',
    '',
    `We received a request to reset the password for ${safeEmail}.`,
    '',
    'Reset your password using this secure one-time link:',
    href,
    '',
    "If you didn't request this, you can safely ignore this email — your password will not change.",
    '',
    'Astras AI · https://astrasai.in',
  ].join('\n');

  return { subject, text, html };
}
