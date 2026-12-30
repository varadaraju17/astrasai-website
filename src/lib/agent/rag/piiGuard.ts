/**
 * Backward-compatible wrapper around Astras AI Shield (`src/lib/shield`).
 * Upgrades all 26 existing callers with Indic-digit normalization, GSTIN Mod-36,
 * UPI/VPA detection, OTP/PIN/password detection, and default email protection
 * while preserving existing function signatures and prompt-injection firewall rules.
 */
import {
  applyRedaction,
  countCategories,
  detectEntities,
  isValidLuhn,
  isValidVerhoeff,
} from '@/lib/shield';

export { isValidLuhn, isValidVerhoeff };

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
 * Powered by `src/lib/shield` (`india-strict` detectors for Aadhaar/Indic digits, PAN, GSTIN,
 * UPI, bank accounts, OTP/PIN/passwords, phones, cards, and secrets).
 * Preserves business emails by default unless caller passes `{ redactEmails: true }`.
 * Outbound AI transports use `protectOutboundPrompt` (`redactEmails: true` by default).
 */
export function redactPiiText(
  text: string,
  options: { redactEmails?: boolean } = {}
): PiiRedactionResult {
  const detections = detectEntities(text, {
    profile: 'india-strict',
    redactEmails: options.redactEmails ?? false,
  });
  const redactedText = applyRedaction(text, detections, 'legacy');
  const categoryCounts = countCategories(detections);
  return {
    redactedText,
    redactionCount: detections.length,
    categories: Object.keys(categoryCounts),
  };
}

/**
 * Indirect prompt-injection firewall for untrusted uploaded documents / crawled pages.
 * Strips invisible zero-width control chars, XML/control boundary tags, and flags override cues.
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
