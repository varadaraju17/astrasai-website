export interface ContactEmailInput {
  name: string;
  email: string;
  phone?: string;
  company?: string;
  service: string;
  message: string;
  requestId?: string;
  submittedAt?: Date;
  logoSrc?: string;
}

export interface ContactEmailContent {
  subject: string;
  replyTo: string;
  text: string;
  html: string;
}

export const DEFAULT_EMAIL_LOGO_URL = 'https://astrasai.in/icons/icon-192.png';
export const EMAIL_LOGO_CID = 'astras-logo';

const SAFE_EMAIL_RE = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/;
const FONT_STACK =
  "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Helvetica,Arial,sans-serif";

export function escapeHtml(input: string): string {
  return input
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function sanitizeHeaderValue(input: string, maxLen = 140): string {
  return input
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function safeMailtoHref(email: string, subject: string): string {
  const cleaned = sanitizeHeaderValue(email, 254);
  if (!SAFE_EMAIL_RE.test(cleaned)) {
    return '#';
  }
  return `mailto:${encodeURIComponent(cleaned)}?subject=${encodeURIComponent(`Re: ${subject}`)}`;
}

function safeLogoSrc(logoSrc?: string): string {
  const candidate = (logoSrc ?? DEFAULT_EMAIL_LOGO_URL).trim();
  if (candidate === `cid:${EMAIL_LOGO_CID}`) return candidate;
  if (/^https:\/\/[^\s"'<>]+$/i.test(candidate)) return candidate;
  return DEFAULT_EMAIL_LOGO_URL;
}

function formatTimestamp(date: Date): { ist: string; utc: string } {
  const ist = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
  const utc = `${date.toISOString().replace('T', ' ').slice(0, 16)} UTC`;
  return { ist: `${ist} IST`, utc };
}

function detailRow(label: string, valueHtml: string, isLast = false): string {
  const border = isLast ? '' : 'border-bottom:1px solid #E5EEF1;';
  return `
                <tr>
                  <td style="padding:12px 16px;width:128px;vertical-align:top;background-color:#F4F9FA;font-family:${FONT_STACK};font-size:11px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#4A6B78;${border}">${escapeHtml(label)}</td>
                  <td style="padding:12px 16px;vertical-align:top;background-color:#FFFFFF;font-family:${FONT_STACK};font-size:14px;line-height:1.5;color:#07212B;${border}">${valueHtml}</td>
                </tr>`;
}

/**
 * Builds a Gmail/Outlook/mobile-safe branded Aurora Porcelain contact notification
 * email (HTML + plain-text fallback) with the Astras AI logo, dual action buttons,
 * strict HTML escaping, and header-injection protection.
 */
export function buildContactEmailContent(input: ContactEmailInput): ContactEmailContent {
  const safeName = sanitizeHeaderValue(input.name, 100);
  const safeEmail = sanitizeHeaderValue(input.email, 254);
  const safePhone = input.phone ? sanitizeHeaderValue(input.phone, 40) : '';
  const safeCompany = input.company ? sanitizeHeaderValue(input.company, 120) : '';
  const safeService = sanitizeHeaderValue(input.service, 100);
  const safeRequestId = input.requestId ? sanitizeHeaderValue(input.requestId, 64) : '';
  const rawMessage = input.message.trim();
  const timestamp = formatTimestamp(input.submittedAt ?? new Date());
  const logoSrc = safeLogoSrc(input.logoSrc);

  const subject = `New Inquiry — ${safeService} (${safeName})`;
  const preheader = `${safeName}${safeCompany ? ` (${safeCompany})` : ''} reached out about ${safeService}.`;
  const replyHref = safeMailtoHref(safeEmail, safeService);
  const safeTelHref = safePhone ? `tel:${safePhone.replace(/[^\d+]/g, '')}` : '';

  const rows: Array<{ label: string; html: string }> = [
    { label: 'Name', html: `<strong style="color:#07212B;">${escapeHtml(safeName)}</strong>` },
    {
      label: 'Email',
      html: SAFE_EMAIL_RE.test(safeEmail)
        ? `<a href="mailto:${encodeURIComponent(safeEmail)}" style="color:#0C7C92;text-decoration:none;font-weight:600;">${escapeHtml(safeEmail)}</a>`
        : escapeHtml(safeEmail),
    },
    ...(safePhone
      ? [
          {
            label: 'Phone',
            html: `<a href="${escapeHtml(safeTelHref)}" style="color:#07212B;text-decoration:none;font-weight:500;">${escapeHtml(safePhone)}</a>`,
          },
        ]
      : []),
    ...(safeCompany ? [{ label: 'Company', html: escapeHtml(safeCompany) }] : []),
    {
      label: 'Service',
      html: `<span style="display:inline-block;padding:3px 10px;border-radius:999px;background-color:#E6F4F7;border:1px solid #BFE3EA;color:#0C7C92;font-size:12px;font-weight:600;">${escapeHtml(safeService)}</span>`,
    },
  ];

  const rowsHtml = rows
    .map((r, idx) => detailRow(r.label, r.html, idx === rows.length - 1))
    .join('');

  const messageHtml = escapeHtml(rawMessage).replaceAll('\r\n', '\n').replaceAll('\n', '<br/>');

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
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background-color:#FFFFFF;border-radius:18px;overflow:hidden;border:1px solid #D5E4E9;box-shadow:0 12px 32px rgba(7,33,43,0.08);">
          <!-- Header bar -->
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
                    <div style="font-family:${FONT_STACK};font-size:11.5px;letter-spacing:0.02em;color:#B4CED7;margin-top:2px;">
                      AI Engineering &amp; Automation Studio
                    </div>
                  </td>
                  <td align="right" valign="middle">
                    <span style="display:inline-block;padding:5px 11px;border-radius:999px;background-color:#103442;border:1px solid #1E5A6E;font-family:${FONT_STACK};font-size:10.5px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#67E8F9;white-space:nowrap;">
                      New Inquiry
                    </span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Hero lead summary -->
          <tr>
            <td style="padding:26px 28px 18px;background-color:#FFFFFF;border-bottom:1px solid #EBF2F5;">
              <h1 style="margin:0 0 6px;font-family:${FONT_STACK};font-size:23px;line-height:1.25;font-weight:700;letter-spacing:-0.015em;color:#07212B;">
                ${escapeHtml(safeService)}
              </h1>
              <p style="margin:0 0 12px;font-family:${FONT_STACK};font-size:14px;line-height:1.5;color:#4A6B78;">
                Inquiry submitted by <strong style="color:#07212B;">${escapeHtml(safeName)}</strong>${safeCompany ? ` from <strong style="color:#07212B;">${escapeHtml(safeCompany)}</strong>` : ''}.
              </p>
              <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td style="padding:5px 10px;border-radius:8px;background-color:#F4F9FA;border:1px solid #E2ECEF;font-family:${FONT_STACK};font-size:11.5px;color:#4A6B78;">
                    <strong style="color:#07212B;">Received:</strong> ${escapeHtml(timestamp.ist)}
                  </td>
                  ${
                    safeRequestId
                      ? `<td width="8"></td>
                  <td style="padding:5px 10px;border-radius:8px;background-color:#F4F9FA;border:1px solid #E2ECEF;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;color:#4A6B78;">
                    Ref: ${escapeHtml(safeRequestId.slice(0, 12))}
                  </td>`
                      : ''
                  }
                </tr>
              </table>
            </td>
          </tr>

          <!-- Lead details table -->
          <tr>
            <td style="padding:22px 28px 6px;">
              <p style="margin:0 0 10px;font-family:${FONT_STACK};font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#4A6B78;">
                Lead Details
              </p>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:1px solid #DCE8EC;border-radius:12px;overflow:hidden;border-collapse:separate;">
                ${rowsHtml}
              </table>
            </td>
          </tr>

          <!-- Project message block -->
          <tr>
            <td style="padding:22px 28px 8px;">
              <p style="margin:0 0 10px;font-family:${FONT_STACK};font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#4A6B78;">
                Project Message
              </p>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-left:4px solid #0C7C92;border-top:1px solid #E5EEF1;border-right:1px solid #E5EEF1;border-bottom:1px solid #E5EEF1;background-color:#F7FBFC;border-radius:0 12px 12px 0;">
                <tr>
                  <td style="padding:18px 20px;font-family:${FONT_STACK};font-size:14.5px;line-height:1.68;color:#07212B;">
                    ${messageHtml}
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Action buttons -->
          <tr>
            <td style="padding:24px 28px 28px;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td>
                    <a href="${escapeHtml(replyHref)}" style="display:inline-block;padding:12px 22px;border-radius:10px;background-color:#0C7C92;color:#FFFFFF;font-family:${FONT_STACK};font-size:14px;font-weight:600;text-decoration:none;border:1px solid #0C7C92;">
                      Reply to ${escapeHtml(safeName)} &rarr;
                    </a>
                  </td>
                  <td width="10"></td>
                  <td>
                    <a href="https://astrasai.in/admin" style="display:inline-block;padding:12px 18px;border-radius:10px;background-color:#FFFFFF;color:#07212B;font-family:${FONT_STACK};font-size:13.5px;font-weight:600;text-decoration:none;border:1px solid #CBDCE2;">
                      Open Admin &#8599;
                    </a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color:#F4F9FA;padding:18px 28px;border-top:1px solid #E2ECEF;font-family:${FONT_STACK};font-size:11.5px;line-height:1.65;color:#4A6B78;">
              <div style="color:#07212B;font-weight:600;margin-bottom:2px;">
                Astras AI &middot; Bengaluru, India
              </div>
              <div>
                <a href="https://astrasai.in" style="color:#0C7C92;text-decoration:none;">astrasai.in</a>
                &nbsp;&middot;&nbsp;
                <a href="mailto:services@astrasai.in" style="color:#0C7C92;text-decoration:none;">services@astrasai.in</a>
                &nbsp;&middot;&nbsp;
                ${escapeHtml(timestamp.utc)}
              </div>
              ${safeRequestId ? `<div style="margin-top:4px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:10.5px;color:#5F7E8B;">Request ID: ${escapeHtml(safeRequestId)}</div>` : ''}
              <div style="margin-top:6px;color:#5F7E8B;">
                Hit <strong>Reply</strong> to respond directly to ${escapeHtml(safeName)}${SAFE_EMAIL_RE.test(safeEmail) ? ` (${escapeHtml(safeEmail)})` : ''}.
              </div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const text = [
    'ASTRAS AI — NEW WEBSITE INQUIRY',
    '================================',
    `Service:  ${safeService}`,
    `Name:     ${safeName}`,
    `Email:    ${safeEmail}`,
    safePhone ? `Phone:    ${safePhone}` : null,
    safeCompany ? `Company:  ${safeCompany}` : null,
    `Received: ${timestamp.ist} (${timestamp.utc})`,
    safeRequestId ? `Ref ID:   ${safeRequestId}` : null,
    '',
    'PROJECT MESSAGE',
    '--------------------------------',
    rawMessage,
    '--------------------------------',
    '',
    'Reply directly to this email to respond to the sender.',
    'Astras AI · https://astrasai.in/contact · services@astrasai.in',
  ]
    .filter((line) => line !== null)
    .join('\n');

  return {
    subject,
    replyTo: safeEmail,
    text,
    html,
  };
}
