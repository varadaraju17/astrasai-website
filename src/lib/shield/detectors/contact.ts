import type { Detection, NormalizedText, ShieldOptions } from '../types';
import { mapSpanToOriginal } from '../normalization/unicode';

const EMAIL_RE = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;

const PHONE_IN_RE = /(?<!\d)(?:(?:\+91|0091|91)[\s-]?|0)?([6-9]\d{4}[\s-]?\d{5})(?!\d)/g;

const PHONE_INTL_RE =
  /(?<!\d)(\+\d{1,3}[\s-]?(?:\(?\d{2,4}\)?[\s.-]?)?\d{3,4}[\s.-]?\d{4}|\(\d{3}\)[\s.-]?\d{3}[\s.-]?\d{4}|\d{3}[.-]\d{3}[.-]\d{4})(?!\d)/g;

const ORDER_ID_PREFIX_RE = /(?:order|invoice|inv|txn|ref|build|ticket|po|sku|id)\s*[#:=-]?\s*$/i;

const IPV4_RE =
  /(?<!\d)(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(?!\d)/g;

export function detectContact(norm: NormalizedText, options: ShieldOptions): Detection[] {
  const { text } = norm;
  const out: Detection[] = [];

  const shouldRedactEmails =
    options.redactEmails !== undefined ? options.redactEmails : options.profile !== 'legacy-compat';

  if (shouldRedactEmails) {
    for (const m of text.matchAll(EMAIL_RE)) {
      const start = m.index ?? 0;
      const end = start + m[0].length;
      const span = mapSpanToOriginal(norm, start, end);
      out.push({
        type: 'email',
        start: span.start,
        end: span.end,
        confidence: 0.96,
        ruleId: 'email.standard',
        reasons: ['format_match'],
      });
    }
  }

  for (const m of text.matchAll(PHONE_IN_RE)) {
    const start = m.index ?? 0;
    const raw = m[0];
    const digits = raw.replace(/\D/g, '');
    if (digits.length < 10 || digits.length > 13) continue;
    // Skip explicit order/invoice/build/ticket IDs
    const prefix = text.slice(Math.max(0, start - 16), start);
    if (ORDER_ID_PREFIX_RE.test(prefix) && !raw.includes('+')) continue;
    const end = start + raw.length;
    const span = mapSpanToOriginal(norm, start, end);
    out.push({
      type: 'phone',
      start: span.start,
      end: span.end,
      confidence: raw.includes('+91') || digits.length === 10 ? 0.94 : 0.88,
      ruleId: 'phone.in_mobile',
      reasons: ['format_match'],
    });
  }

  for (const m of text.matchAll(PHONE_INTL_RE)) {
    const start = m.index ?? 0;
    const raw = m[0];
    const digits = raw.replace(/\D/g, '');
    if (digits.length < 10 || digits.length > 15) continue;
    const end = start + raw.length;
    const span = mapSpanToOriginal(norm, start, end);
    out.push({
      type: 'phone',
      start: span.start,
      end: span.end,
      confidence: 0.88,
      ruleId: 'phone.intl',
      reasons: ['format_match'],
    });
  }

  if (options.redactIpv4) {
    for (const m of text.matchAll(IPV4_RE)) {
      const start = m.index ?? 0;
      const end = start + m[0].length;
      const span = mapSpanToOriginal(norm, start, end);
      out.push({
        type: 'ipv4',
        start: span.start,
        end: span.end,
        confidence: 0.82,
        ruleId: 'ip.ipv4',
        reasons: ['format_match'],
      });
    }
  }

  return out;
}
