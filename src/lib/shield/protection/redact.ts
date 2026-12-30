import type { Detection, ShieldEntityType } from '../types';

const LEGACY_PLACEHOLDER: Record<ShieldEntityType, string> = {
  private_key: '[REDACTED_PRIVATE_KEY]',
  jwt: '[REDACTED_JWT]',
  api_key: '[REDACTED_API_KEY]',
  otp_pin: '[REDACTED_OTP]',
  password: '[REDACTED_PASSWORD]',
  aadhaar: '[REDACTED_AADHAAR]',
  gstin: '[REDACTED_GSTIN]',
  pan: '[REDACTED_PAN]',
  card_number: '[REDACTED_CARD]',
  upi: '[REDACTED_UPI]',
  bank_account: '[REDACTED_BANK_ACCOUNT]',
  ssn: '[REDACTED_SSN]',
  phone: '[REDACTED_PHONE]',
  email: '[REDACTED_EMAIL]',
  ifsc: '[REDACTED_IFSC]',
  passport: '[REDACTED_PASSPORT]',
  voter_id: '[REDACTED_VOTER_ID]',
  ipv4: '[REDACTED_IP]',
};

/**
 * Replaces detected spans with typed placeholders.
 * - `mode: 'typed'` (default): request-scoped consistent labels `[AADHAAR_1]`, `[UPI_1]`.
 * - `mode: 'legacy'`: static `[REDACTED_AADHAAR]`, `[REDACTED_PAN]` labels for backward compat.
 */
export function applyRedaction(
  original: string,
  detections: readonly Detection[],
  mode: 'typed' | 'legacy' = 'typed'
): string {
  if (detections.length === 0) return original;

  const sorted = [...detections].sort((a, b) => a.start - b.start);
  const labelByValue = new Map<string, string>();
  const seqByType = new Map<ShieldEntityType, number>();

  // Assign deterministic sequential IDs left-to-right (collision-safe for repeated entities)
  const parts: string[] = [];
  let cursor = 0;
  for (const d of sorted) {
    if (d.start < cursor || d.end > original.length) continue;
    parts.push(original.slice(cursor, d.start));

    let placeholder: string;
    if (mode === 'legacy') {
      placeholder = LEGACY_PLACEHOLDER[d.type] ?? '[REDACTED]';
    } else {
      const valueKey = `${d.type}:${original.slice(d.start, d.end).toLowerCase().replace(/\s+/g, '')}`;
      const existing = labelByValue.get(valueKey);
      if (existing) {
        placeholder = existing;
      } else {
        const nextIdx = (seqByType.get(d.type) ?? 0) + 1;
        seqByType.set(d.type, nextIdx);
        placeholder = `[${d.type.toUpperCase()}_${nextIdx}]`;
        labelByValue.set(valueKey, placeholder);
      }
    }

    parts.push(placeholder);
    cursor = d.end;
  }
  parts.push(original.slice(cursor));
  return parts.join('');
}
