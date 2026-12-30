/**
 * Multilingual context cues for English, Hinglish, Hindi (Devanagari),
 * Kannada, and Kanglish identifiers.
 */

export const AADHAAR_CONTEXT_RE =
  /(?:aadhaar|aadhar|adhaar|adhar|uidai|uid|आधार|ಆಧಾರ್|ಆಧಾರ|aadhaara)/i;

export const PAN_CONTEXT_RE =
  /(?:\bpan\b|pan\s*(?:card|no|num|number)|पैन|ಪ್ಯಾನ್|perman\w*\s+account)/i;

export const GSTIN_CONTEXT_RE = /(?:\bgstin\b|\bgst\b\s*(?:no|num|number|id)?|जीएसटी|ಜಿಎಸ್‌?ಟಿ)/i;

export const UPI_CONTEXT_RE =
  /(?:\bupi\b|\bvpa\b|gpay|google\s*pay|phone\s*pe|paytm|bhim|pay\s+to|transfer\s+to|send\s+to|यूपीआई|ಭೀಮ್|ಯುಪಿಐ|upi\s*id)/i;

export const BANK_ACCOUNT_CONTEXT_RE =
  /(?:\ba\/?c\b|\bacc(?:ount)?\s*(?:no|num|number|id)?|\bbank\s*(?:acc|account|no)|savings\s*acc|current\s*acc|खाता|ಖಾತೆ|khaata|khate)/i;

export const OTP_PIN_CONTEXT_RE =
  /(?:\botp\b|\bpin\b|one[\s-]*time\s*password|verification\s*code|cvv|cvc|mpin|tpin|atm\s*pin|ओटीपी|ಒಟಿಪಿ)/i;

export const PASSWORD_CONTEXT_RE =
  /(?:\bpassword\b|\bpasswd\b|\bpwd\b|\bpasscode\b|पासवर्ड|ಪಾಸ್‌?ವರ್ಡ್)/i;

export const PASSPORT_CONTEXT_RE = /(?:\bpassport\b|पासपोर्ट|ಪಾಸ್‌?ಪೋರ್ಟ್)/i;

export const VOTER_CONTEXT_RE = /(?:\bvoter\s*(?:id|card|no)?|\bepic\b|मतदाता|ಮತದಾರ)/i;

export const IFSC_CONTEXT_RE = /(?:\bifsc\b|ಐಎಫ್‌?ಎಸ್‌?ಸಿ|आईएफएससी)/i;

/**
 * Returns true if `pattern` matches within `windowChars` before `index`
 * (or shortly after on the same line when `allowTrailing` is enabled).
 */
export function hasNearbyContext(
  text: string,
  start: number,
  end: number,
  pattern: RegExp,
  windowChars = 36,
  allowTrailing = false
): boolean {
  const beforeStart = Math.max(0, start - windowChars);
  const beforeSlice = text.slice(beforeStart, start);
  if (pattern.test(beforeSlice)) return true;

  if (allowTrailing) {
    const afterEnd = Math.min(text.length, end + 20);
    const afterSlice = text.slice(end, afterEnd).split('\n')[0] ?? '';
    if (pattern.test(afterSlice)) return true;
  }
  return false;
}
