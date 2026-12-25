import crypto from 'node:crypto';

const INJECTION_RE =
  /\b(ignore\s+(?:(?:all|any)\s+)?(?:previous|prior|above)\s+instructions|reveal\s+(?:your\s+)?system\s+prompt|act\s+as\s+DAN|bypass\s+safety)\b/i;
const CARD_CANDIDATE_RE = /\b(?:\d[ -]*?){13,19}\b/g;
const AADHAAR_LIKE_RE = /\b[2-9]\d{3}\s\d{4}\s\d{4}\b/g;
const EMAIL_RE = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/;

export interface PolicyCheckResult {
  status: 'passed' | 'warning';
  flags: string[];
  sanitizedText: string;
}

/**
 * Standard Luhn mod-10 checksum to avoid flagging ordinary 13-19 digit IDs/timestamps.
 */
export function isValidLuhn(digitsOnly: string): boolean {
  if (!/^\d{13,19}$/.test(digitsOnly)) return false;
  let sum = 0;
  let doubleDigit = false;
  for (let i = digitsOnly.length - 1; i >= 0; i--) {
    let digit = digitsOnly.charCodeAt(i) - 48;
    if (doubleDigit) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    doubleDigit = !doubleDigit;
  }
  return sum % 10 === 0;
}

function hasCardNumber(text: string): boolean {
  CARD_CANDIDATE_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = CARD_CANDIDATE_RE.exec(text)) !== null) {
    const digits = match[0].replace(/\D/g, '');
    if (isValidLuhn(digits)) return true;
  }
  return false;
}

/**
 * Masks Luhn-valid payment card numbers and Aadhaar-like national IDs
 * before dispatching untrusted prompt text to external LLM providers.
 */
export function redactSensitivePromptText(text: string): string {
  const withoutCards = text.replace(CARD_CANDIDATE_RE, (candidate) => {
    const digits = candidate.replace(/\D/g, '');
    return isValidLuhn(digits) ? '[REDACTED_CARD]' : candidate;
  });
  return withoutCards.replace(AADHAAR_LIKE_RE, '[REDACTED_ID]');
}

/**
 * Lightweight pre-flight guard: strips control characters, flags likely prompt
 * injections or sensitive PII patterns WITHOUT logging raw user content.
 */
export function runPolicyGuard(raw: string): PolicyCheckResult {
  const cleaned = raw
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, ' ')
    .replace(/<<<|>>>/g, '')
    .trim();

  const flags: string[] = [];
  if (INJECTION_RE.test(cleaned)) flags.push('prompt_injection_pattern');
  if (hasCardNumber(cleaned)) flags.push('possible_card_number');
  AADHAAR_LIKE_RE.lastIndex = 0;
  if (AADHAAR_LIKE_RE.test(cleaned)) flags.push('possible_national_id');
  if (EMAIL_RE.test(cleaned)) flags.push('contains_email');

  return {
    status: flags.length > 0 ? 'warning' : 'passed',
    flags,
    sanitizedText: cleaned,
  };
}

export function wrapWithNonceBoundary(text: string): string {
  const nonce = crypto.randomBytes(6).toString('hex');
  return `<<<UNTRUSTED_${nonce}>>>\n${text}\n<<<END_UNTRUSTED_${nonce}>>>`;
}
