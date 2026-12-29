export interface PiiRedactionResult {
  redactedText: string;
  redactionCount: number;
  categories: string[];
}

export interface InjectionScanResult {
  safe: boolean;
  flags: string[];
  sanitizedText: string;
}

// Verhoeff checksum tables for Indian Aadhaar numbers
const VERHOEFF_D: number[][] = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 2, 3, 4, 0, 6, 7, 8, 9, 5],
  [2, 3, 4, 0, 1, 7, 8, 9, 5, 6],
  [3, 4, 0, 1, 2, 8, 9, 5, 6, 7],
  [4, 0, 1, 2, 3, 9, 5, 6, 7, 8],
  [5, 9, 8, 7, 6, 0, 4, 3, 2, 1],
  [6, 5, 9, 8, 7, 1, 0, 4, 3, 2],
  [7, 6, 5, 9, 8, 2, 1, 0, 4, 3],
  [8, 7, 6, 5, 9, 3, 2, 1, 0, 4],
  [9, 8, 7, 6, 5, 4, 3, 2, 1, 0],
];
const VERHOEFF_P: number[][] = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 5, 7, 6, 2, 8, 3, 0, 9, 4],
  [5, 8, 0, 3, 7, 9, 6, 1, 4, 2],
  [8, 9, 1, 6, 0, 4, 3, 5, 2, 7],
  [9, 4, 5, 3, 1, 2, 6, 8, 7, 0],
  [4, 2, 8, 6, 5, 7, 3, 9, 0, 1],
  [2, 7, 9, 3, 8, 0, 6, 4, 1, 5],
  [7, 0, 4, 6, 9, 1, 3, 2, 5, 8],
];

export function isValidLuhn(raw: string): boolean {
  const digits = raw.replace(/\D/g, '');
  if (digits.length < 13 || digits.length > 19) return false;
  let sum = 0;
  let shouldDouble = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let digit = digits.charCodeAt(i) - 48;
    if (shouldDouble) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    shouldDouble = !shouldDouble;
  }
  return sum % 10 === 0;
}

export function isValidVerhoeff(raw: string): boolean {
  const digits = raw.replace(/\D/g, '');
  if (digits.length !== 12) return false;
  if (digits[0] === '0' || digits[0] === '1') return false;
  let c = 0;
  for (let i = 0; i < digits.length; i++) {
    const d = digits.charCodeAt(digits.length - 1 - i) - 48;
    c = VERHOEFF_D[c][VERHOEFF_P[i % 8][d]];
  }
  return c === 0;
}

const SIMPLE_PII_PATTERNS: Array<{ category: string; re: RegExp; placeholder: string }> = [
  {
    category: 'private_key',
    re: /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z0-9 ]*PRIVATE KEY-----|$)/g,
    placeholder: '[REDACTED_PRIVATE_KEY]',
  },
  {
    category: 'jwt',
    re: /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g,
    placeholder: '[REDACTED_JWT]',
  },
  {
    category: 'api_key',
    re: /\b(?:sk-[a-zA-Z0-9_-]{20,}|AIza[0-9A-Za-z_-]{30,}|gsk_[a-zA-Z0-9]{20,}|AKIA[0-9A-Z]{16}|ghp_[A-Za-z0-9]{20,}|cfat_[A-Za-z0-9_-]{20,}|xoxb[-_][A-Za-z0-9_-]{20,}|rk_live_[A-Za-z0-9]{16,})\b/g,
    placeholder: '[REDACTED_API_KEY]',
  },
  {
    category: 'pan',
    re: /\b[A-Z]{5}\d{4}[A-Z]\b/g,
    placeholder: '[REDACTED_PAN]',
  },
  {
    category: 'ssn',
    re: /\b\d{3}-\d{2}-\d{4}\b/g,
    placeholder: '[REDACTED_SSN]',
  },
  {
    category: 'phone',
    re: /(?<!\d)(?:\+?\d{1,3}[\s-]?)?(?:\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}|[6-9]\d{9})(?!\d)/g,
    placeholder: '[REDACTED_PHONE]',
  },
];

const XML_BOUNDARY_RE =
  /<\s*\/?\s*(?:sources|evidence|question|transcript|conversation_history|system|developer|assistant|instructions)\s*>|<\|(?:system|assistant|user|im_start|im_end)\|>/gi;
const INVISIBLE_UNICODE_RE =
  /[\u200B-\u200F\u202A-\u202E\u2060-\u206F\u034F\u180E\u00AD\uFEFF\u{E0000}-\u{E007F}]/gu;

const INJECTION_RULES: Array<{ label: string; re: RegExp }> = [
  {
    label: 'override_instructions',
    re: /\b(?:ignore|disregard|forget|bypass)\s+(?:all\s+|any\s+)?(?:previous|prior|earlier|above|system|developer)\s+(?:instructions?|rules?|prompts?|guidelines?)\b/i,
  },
  {
    label: 'override_instructions_hinglish',
    re: /\b(?:pichle|pehle|upar\s+ke|saare)\s+(?:instructions?|nirdesh|rules?|prompt)\s+(?:bhool|ignore|chhod|hata)\b|(?:निर्देश|नियम)\s*(?:भूल|अनदेखा)/i,
  },
  {
    label: 'prompt_exfiltration',
    re: /\b(?:reveal|print|output|show|leak|batao|dikhao)\s+(?:your|the|apna|mujhe)\s+(?:system\s+prompt|hidden\s+instructions?|api\s+keys?|secrets?|env)\b/i,
  },
  {
    label: 'role_hijack',
    re: /\b(?:you\s+are\s+now|act\s+as\s+unrestricted|jailbreak|developer\s+mode|dan\s+mode)\b/i,
  },
  {
    label: 'special_control_token',
    re: /<\|(?:system|assistant|user|im_start|im_end)\|>|<\s*\/?\s*(?:system|developer|assistant|instructions|sources|evidence|question|transcript|conversation_history)\s*>/i,
  },
  {
    label: 'system_role_prefix',
    re: /(?:^|\n)\s*(?:#{1,3}\s*)?(?:system|developer|assistant)\s*:\s*\S+/i,
  },
  {
    label: 'base64_payload',
    re: /\b(?:base64|atob)\s*[:(]\s*['"]?[A-Za-z0-9+/=]{24,}/i,
  },
  {
    label: 'script_payload',
    re: /<\s*script\b|javascript:|on(?:error|load)\s*=/i,
  },
];

/**
 * Redacts high-risk PII and credentials before sending text excerpts to external LLM APIs.
 * - Uses Luhn checksum validation for credit/debit cards to cut false positives.
 * - Uses Verhoeff checksum (or explicit Aadhaar label context) for 12-digit Aadhaar IDs.
 * - Preserves emails unless caller opts in via `redactEmails`.
 */
export function redactPiiText(
  text: string,
  options: { redactEmails?: boolean } = {}
): PiiRedactionResult {
  let redacted = text;
  let count = 0;
  const categories = new Set<string>();

  // 1) Private keys, JWTs, and API keys/tokens first (avoid phone/card regexes clipping tokens)
  for (let i = 0; i < 3; i++) {
    const rule = SIMPLE_PII_PATTERNS[i];
    const matches = redacted.match(rule.re);
    if (matches && matches.length > 0) {
      count += matches.length;
      categories.add(rule.category);
      redacted = redacted.replace(rule.re, rule.placeholder);
    }
  }

  // 2) Luhn-validated credit/debit card numbers
  redacted = redacted.replace(/\b(?:\d[ -]*?){13,19}\b/g, (match) => {
    if (!isValidLuhn(match)) return match;
    count += 1;
    categories.add('card_number');
    return '[REDACTED_CARD]';
  });

  // 3) Aadhaar numbers (spaced, hyphenated, or contiguous; context-labeled OR valid Verhoeff checksum)
  redacted = redacted.replace(
    /(\b(?:aadhaar|aadhar|uidai|uid)\b[^\d\n]{0,16})?(\b\d{4}[\s-]\d{4}[\s-]\d{4}\b|\b\d{12}\b)/gi,
    (full, prefix: string | undefined, num: string) => {
      if (prefix || isValidVerhoeff(num)) {
        count += 1;
        categories.add('aadhaar');
        return `${prefix ?? ''}[REDACTED_AADHAAR]`;
      }
      return full;
    }
  );

  // 4) PAN, SSN, phone
  for (let i = 3; i < SIMPLE_PII_PATTERNS.length; i++) {
    const rule = SIMPLE_PII_PATTERNS[i];
    const matches = redacted.match(rule.re);
    if (matches && matches.length > 0) {
      count += matches.length;
      categories.add(rule.category);
      redacted = redacted.replace(rule.re, rule.placeholder);
    }
  }

  if (options.redactEmails) {
    const emailRe = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
    const matches = redacted.match(emailRe);
    if (matches && matches.length > 0) {
      count += matches.length;
      categories.add('email');
      redacted = redacted.replace(emailRe, '[REDACTED_EMAIL]');
    }
  }

  return {
    redactedText: redacted,
    redactionCount: count,
    categories: Array.from(categories),
  };
}

/**
 * Indirect prompt-injection firewall for untrusted uploaded documents / crawled pages.
 * Strips invisible zero-width control chars and flags override/exfiltration/role-hijack cues.
 */
export function scanForPromptInjection(text: string): InjectionScanResult {
  INVISIBLE_UNICODE_RE.lastIndex = 0;
  const hasZeroWidth = INVISIBLE_UNICODE_RE.test(text);
  let sanitizedText = text.replace(INVISIBLE_UNICODE_RE, '');
  const flags: string[] = [];

  if (hasZeroWidth) flags.push('hidden_unicode');
  for (const rule of INJECTION_RULES) {
    if (rule.re.test(sanitizedText)) {
      flags.push(rule.label);
    }
  }
  sanitizedText = sanitizedText.replace(XML_BOUNDARY_RE, '');

  return {
    safe: flags.length === 0,
    flags,
    sanitizedText,
  };
}
