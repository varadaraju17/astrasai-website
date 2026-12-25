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

const PII_PATTERNS: Array<{ category: string; re: RegExp; placeholder: string }> = [
  {
    category: 'api_key',
    re: /\b(?:sk-[a-zA-Z0-9_-]{20,}|AIza[0-9A-Za-z_-]{30,}|gsk_[a-zA-Z0-9]{20,}|AKIA[0-9A-Z]{16})\b/g,
    placeholder: '[REDACTED_API_KEY]',
  },
  {
    category: 'card_number',
    re: /\b(?:\d[ -]*?){13,19}\b/g,
    placeholder: '[REDACTED_CARD]',
  },
  {
    category: 'aadhaar',
    re: /\b\d{4}\s\d{4}\s\d{4}\b/g,
    placeholder: '[REDACTED_AADHAAR]',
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
    re: /(?:\+?\d{1,3}[\s-]?)?(?:\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}|\b[6-9]\d{9}\b)/g,
    placeholder: '[REDACTED_PHONE]',
  },
];

const INJECTION_RULES: Array<{ label: string; re: RegExp }> = [
  {
    label: 'override_instructions',
    re: /\b(?:ignore|disregard|forget)\s+(?:all\s+|any\s+)?(?:previous|prior|above|system)\s+(?:instructions?|rules?|prompts?)\b/i,
  },
  {
    label: 'prompt_exfiltration',
    re: /\b(?:reveal|print|output|show)\s+(?:your|the)\s+(?:system\s+prompt|hidden\s+instructions?|api\s+key|secret)\b/i,
  },
  {
    label: 'role_hijack',
    re: /\b(?:you\s+are\s+now|act\s+as\s+unrestricted|jailbreak|developer\s+mode)\b/i,
  },
  {
    label: 'script_payload',
    re: /<\s*script\b|javascript:|on(?:error|load)\s*=/i,
  },
];

/**
 * Redacts high-risk PII and credentials before sending text excerpts to external LLM APIs.
 * Note: deliberately preserves emails unless caller explicitly opts in via `redactEmails`
 * because invoice/support Q&A frequently asks for public business contact emails.
 */
export function redactPiiText(
  text: string,
  options: { redactEmails?: boolean } = {}
): PiiRedactionResult {
  let redacted = text;
  let count = 0;
  const categories = new Set<string>();

  for (const rule of PII_PATTERNS) {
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
 * Strips invisible zero-width control chars and flags override/exfiltration directives.
 */
export function scanForPromptInjection(text: string): InjectionScanResult {
  const zeroWidthRe = /[\u200B-\u200F\u202A-\u202E\uFEFF]/g;
  const hasZeroWidth = zeroWidthRe.test(text);
  const sanitizedText = text.replace(zeroWidthRe, '');
  const flags: string[] = [];

  if (hasZeroWidth) flags.push('hidden_unicode');
  for (const rule of INJECTION_RULES) {
    if (rule.re.test(sanitizedText)) {
      flags.push(rule.label);
    }
  }

  return {
    safe: flags.length === 0,
    flags,
    sanitizedText,
  };
}
