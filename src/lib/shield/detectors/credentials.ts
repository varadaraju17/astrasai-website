import type { Detection, NormalizedText, ShieldOptions } from '../types';
import { OTP_PIN_CONTEXT_RE, PASSWORD_CONTEXT_RE } from '../normalization/indianLanguages';
import { mapSpanToOriginal } from '../normalization/unicode';

const PRIVATE_KEY_RE =
  /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z0-9 ]*PRIVATE KEY-----|$)/g;

const JWT_RE = /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g;

const API_KEY_RE =
  /\b(?:sk-[a-zA-Z0-9_-]{20,}|AIza[0-9A-Za-z_-]{30,}|gsk_[a-zA-Z0-9]{20,}|AKIA[0-9A-Z]{16}|ghp_[A-Za-z0-9]{20,}|cfat_[A-Za-z0-9_-]{20,}|xoxb[-_][A-Za-z0-9_-]{20,}|rk_live_[A-Za-z0-9]{16,})\b/g;

const SSN_RE = /\b\d{3}-\d{2}-\d{4}\b/g;

// Captures explicit labelled OTP/PIN/CVV/MPIN values (4–8 digits)
const OTP_VALUE_RE = new RegExp(
  `(?:${OTP_PIN_CONTEXT_RE.source})\\s*(?:is|:|=|-)?\\s*(\\d{4,8})\\b`,
  'gi'
);

// Captures explicit labelled password values (non-whitespace, 4–64 chars)
const PASSWORD_VALUE_RE = new RegExp(
  `(?:${PASSWORD_CONTEXT_RE.source})\\s*(?:is|:|=)\\s*([^\\s,;]{4,64})`,
  'gi'
);

export function detectCredentials(norm: NormalizedText, options: ShieldOptions): Detection[] {
  const { text } = norm;
  const out: Detection[] = [];

  const pushAll = (
    re: RegExp,
    type: Detection['type'],
    ruleId: string,
    confidence: number,
    captureGroup = 0
  ) => {
    for (const m of text.matchAll(re)) {
      const fullStart = m.index ?? 0;
      const val = m[captureGroup];
      if (!val) continue;
      const start = captureGroup === 0 ? fullStart : fullStart + Math.max(0, m[0].lastIndexOf(val));
      const end = start + val.length;
      const span = mapSpanToOriginal(norm, start, end);
      out.push({
        type,
        start: span.start,
        end: span.end,
        confidence,
        ruleId,
        reasons: ['credential_pattern'],
      });
    }
  };

  pushAll(PRIVATE_KEY_RE, 'private_key', 'secret.private_key', 0.99);
  pushAll(JWT_RE, 'jwt', 'secret.jwt', 0.98);
  pushAll(API_KEY_RE, 'api_key', 'secret.api_key', 0.98);
  pushAll(SSN_RE, 'ssn', 'id.ssn', 0.92);

  if (options.profile !== 'legacy-compat') {
    pushAll(OTP_VALUE_RE, 'otp_pin', 'secret.otp_pin', 0.93, 1);
    pushAll(PASSWORD_VALUE_RE, 'password', 'secret.password', 0.94, 1);
  }

  return out;
}
