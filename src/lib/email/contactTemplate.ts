export interface ContactEmailInput {
  name: string;
  email: string;
  phone?: string;
  company?: string;
  service: string;
  message: string;
  requestId?: string;
  submittedAt?: Date;
}

export interface ContactEmailContent {
  subject: string;
  replyTo: string;
  text: string;
  html: string;
}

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

const SAFE_EMAIL_RE = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/;

function safeMailtoHref(email: string, subject: string): string {
  const cleaned = sanitizeHeaderValue(email, 254);
  if (!SAFE_EMAIL_RE.test(cleaned)) {
    return '#';
  }
  return `mailto:${encodeURIComponent(cleaned)}?subject=${encodeURIComponent(`Re: ${subject}`)}`;
}

function formatTimestamp(date: Date): { ist: string; utc: string } {
  const ist = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
  const utc = date.toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
  return { ist: `${ist} IST`, utc };
}

function detailRow(label: string, valueHtml: string, isLast = false): string {
  const border = isLast ? '' : 'border-bottom:1px solid #E5EEF1;';
  return `
    <tr>
      <td style="padding:11px 14px;width:130px;vertical-align:top;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:12px;font-weight:600;letter-spacing:0.04em;text-transform:uppercase;color:#4A6B78;${border}">${escapeHtml(label)}</td>
      <td style="padding:11px 14px;vertical-align:top;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:14px;line-height:1.5;color:#07212B;${border}">${valueHtml}</td>
    </tr>`;
}

/**
 * Builds a Gmail/Outlook/mobile-safe branded Aurora Porcelain contact notification
 * email (HTML + plain-text fallback) with strict HTML escaping and header sanitization.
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

  const subject = `New Inquiry — ${safeService} (${safeName})`;
  const preheader = `${safeName}${safeCompany ? ` (${safeCompany})` : ''} inquired about ${safeService}.`;
  const replyHref = safeMailtoHref(safeEmail, safeService);
  const safeTelHref = safePhone ? `tel:${safePhone.replace(/[^\d+]/g, '')}` : '';

  const rows: Array<{ label: string; html: string }> = [
    { label: 'Name', html: `<strong>${escapeHtml(safeName)}</strong>` },
    {
      label: 'Email',
      html: SAFE_EMAIL_RE.test(safeEmail)
        ? `<a href="mailto:${encodeURIComponent(safeEmail)}" style="color:#0C7C92;text-decoration:none;font-weight:500;">${escapeHtml(safeEmail)}</a>`
        : escapeHtml(safeEmail),
    },
    ...(safePhone
      ? [
          {
            label: 'Phone',
            html: `<a href="${escapeHtml(safeTelHref)}" style="color:#07212B;text-decoration:none;">${escapeHtml(safePhone)}</a>`,
          },
        ]
      : []),
    ...(safeCompany ? [{ label: 'Company', html: escapeHtml(safeCompany) }] : []),
    {
      label: 'Service',
      html: `<span style="display:inline-block;padding:3px 10px;border-radius:999px;background:#E6F4F7;border:1px solid #BFE3EA;color:#0C7C92;font-size:12px;font-weight:600;">${escapeHtml(safeService)}</span>`,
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
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:#EFF5F7;-webkit-text-size-adjust:100%;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">${escapeHtml(preheader)}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#EFF5F7;padding:28px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background-color:#FFFFFF;border-radius:16px;overflow:hidden;border:1px solid #D5E4E9;box-shadow:0 8px 24px rgba(7,33,43,0.06);">
          <tr>
            <td style="background-color:#07212B;padding:24px 28px;border-bottom:3px solid #0C7C92;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:18px;font-weight:700;letter-spacing:-0.01em;color:#FFFFFF;">
                    Astras <span style="color:#18C4D8;">AI</span>
                  </td>
                  <td align="right" style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:11px;font-weight:600;letter-spacing:0.08em;text-transform:uppercase;color:#B4CED7;">
                    Website Inquiry
                  </td>
                </tr>
              </table>
              <h1 style="margin:14px 0 4px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:22px;line-height:1.3;font-weight:700;color:#FFFFFF;">
                ${escapeHtml(safeService)}
              </h1>
              <p style="margin:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:13px;color:#CBE0E7;">
                New lead received from ${escapeHtml(safeName)}${safeCompany ? ` · ${escapeHtml(safeCompany)}` : ''}
              </p>
            </td>
          </tr>

          <tr>
            <td style="padding:24px 28px 8px;">
              <p style="margin:0 0 10px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#4A6B78;">
                Lead Details
              </p>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:1px solid #E5EEF1;border-radius:12px;overflow:hidden;background-color:#F8FBFC;">
                ${rowsHtml}
              </table>
            </td>
          </tr>

          <tr>
            <td style="padding:20px 28px 8px;">
              <p style="margin:0 0 10px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#4A6B78;">
                Project Message
              </p>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-left:4px solid #0C7C92;background-color:#F4F9FA;border-radius:0 10px 10px 0;">
                <tr>
                  <td style="padding:16px 18px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:14.5px;line-height:1.65;color:#07212B;">
                    ${messageHtml}
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <tr>
            <td style="padding:22px 28px 26px;">
              <a href="${escapeHtml(replyHref)}" style="display:inline-block;padding:12px 22px;border-radius:10px;background-color:#0C7C92;color:#FFFFFF;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:14px;font-weight:600;text-decoration:none;">
                Reply to ${escapeHtml(safeName)} &rarr;
              </a>
            </td>
          </tr>

          <tr>
            <td style="background-color:#F4F9FA;padding:16px 28px;border-top:1px solid #E5EEF1;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:11.5px;line-height:1.6;color:#4A6B78;">
              <div><strong>Received:</strong> ${escapeHtml(timestamp.ist)} (${escapeHtml(timestamp.utc)})</div>
              ${safeRequestId ? `<div><strong>Request ID:</strong> <span style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;">${escapeHtml(safeRequestId)}</span></div>` : ''}
              <div style="margin-top:4px;">Sent automatically by <strong>Astras AI</strong> via <a href="https://astrasai.in/contact" style="color:#0C7C92;text-decoration:none;">astrasai.in/contact</a>. Hit Reply to respond directly to the sender.</div>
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
    'Message:',
    '--------------------------------',
    rawMessage,
    '--------------------------------',
    '',
    'Reply directly to this email to respond to the sender.',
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
