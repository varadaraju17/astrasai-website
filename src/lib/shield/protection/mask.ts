import type { Detection } from '../types';

function maskToken(type: Detection['type'], raw: string): string {
  if (type === 'aadhaar') {
    const digits = raw.replace(/\D/g, '');
    return digits.length === 12 ? `XXXX XXXX ${digits.slice(-4)}` : 'XXXX XXXX XXXX';
  }
  if (type === 'pan') {
    return raw.length === 10 ? `${raw.slice(0, 2)}******${raw.slice(-2)}` : '**********';
  }
  if (type === 'gstin') {
    return raw.length === 15 ? `${raw.slice(0, 2)}***********${raw.slice(-2)}` : '***************';
  }
  if (type === 'email' || type === 'upi') {
    const at = raw.indexOf('@');
    if (at <= 0) return '***@***';
    const user = raw.slice(0, at);
    const domain = raw.slice(at + 1);
    const visible = user.length <= 2 ? user[0] : user.slice(0, 2);
    return `${visible}***@${domain}`;
  }
  if (type === 'phone') {
    const digits = raw.replace(/\D/g, '');
    return digits.length >= 4 ? `XXXXXX${digits.slice(-4)}` : 'XXXXXXXXXX';
  }
  if (type === 'card_number') {
    const digits = raw.replace(/\D/g, '');
    return digits.length >= 4 ? `XXXX XXXX XXXX ${digits.slice(-4)}` : 'XXXX XXXX XXXX XXXX';
  }
  if (type === 'bank_account') {
    const digits = raw.replace(/\D/g, '');
    return digits.length >= 4
      ? `${'X'.repeat(Math.max(4, digits.length - 4))}${digits.slice(-4)}`
      : 'XXXXXXXX';
  }
  return '[MASKED]';
}

/**
 * Partial display masking strictly for authorised local UI rendering.
 * Never use masked output as an anonymisation guarantee for external AI egress.
 */
export function maskForDisplay(original: string, detections: readonly Detection[]): string {
  if (detections.length === 0) return original;
  const sorted = [...detections].sort((a, b) => a.start - b.start);
  const parts: string[] = [];
  let cursor = 0;
  for (const d of sorted) {
    if (d.start < cursor || d.end > original.length) continue;
    parts.push(original.slice(cursor, d.start));
    parts.push(maskToken(d.type, original.slice(d.start, d.end)));
    cursor = d.end;
  }
  parts.push(original.slice(cursor));
  return parts.join('');
}
