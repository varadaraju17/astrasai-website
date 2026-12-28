export type VerificationStatus = 'verified' | 'partial' | 'warning' | 'unverified';

export interface CitationVerificationResult {
  status: VerificationStatus;
  faithfulnessScore: number;
  verifiedCitations: number[];
  invalidCitations: number[];
  unsupportedClaims: string[];
}

const MONTH_NAME_RE =
  '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';

const DATE_RE = new RegExp(
  `\\b(?:\\d{4}-\\d{2}-\\d{2}|\\d{1,2}[/-]\\d{1,2}[/-]\\d{2,4}|\\d{1,2}\\s+${MONTH_NAME_RE}\\s+\\d{2,4}|${MONTH_NAME_RE}\\s+\\d{1,2},?\\s+\\d{2,4})\\b`,
  'gi'
);

const CURRENCY_AND_PCT_RE =
  /(?:[₹$€£]\s?\d[\d,]*(?:\.\d{1,2})?|\b(?:INR|Rs\.?|USD|EUR|GBP)\s?\d[\d,]*(?:\.\d{1,2})?|\b\d+(?:\.\d{1,2})?%)/gi;

const UNIT_QUANTITY_RE = /\b(\d[\d,]*(?:\.\d+)?)\s+(days?|weeks?|months?|seats?|users?)\b/gi;

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normalizeTextForDigits(text: string): string {
  return text
    .toLowerCase()
    .replace(/(\d),(\d)/g, '$1$2')
    .replace(/\s+/g, ' ');
}

function containsExactNumber(haystack: string, rawNum: string): boolean {
  const num = rawNum.replace(/,/g, '').trim();
  if (!num) return true;
  const re = new RegExp(`(?<!\\d)${escapeRegExp(num)}(?!\\d)`);
  return re.test(haystack);
}

/**
 * Post-generation citation & fact faithfulness verifier (deterministic, 0 LLM tokens).
 * Checks that every cited `[Source #N]`, email, currency/percentage amount, date, and invoice ID
 * actually appears inside the specific cited source chunk(s) (or retrieved chunks when uncited).
 */
export function verifyAnswerCitations(
  answer: string,
  sources: Array<{ id: number; text: string }>
): CitationVerificationResult {
  const sourceMap = new Map(sources.map((s) => [s.id, s.text]));
  const combinedText = sources
    .map((s) => s.text)
    .join('\n')
    .toLowerCase();
  const combinedDigits = normalizeTextForDigits(combinedText);

  // 1) Validate inline [Source #N], [Source #1, #2], and CJK-bracketed 【Source #N】 references
  const citeRe = /[\[【]Source\s*#?(\d+(?:\s*,\s*#?\d+)*)[\]】]/gi;
  const verifiedCitations = new Set<number>();
  const invalidCitations = new Set<number>();
  let match: RegExpExecArray | null;
  while ((match = citeRe.exec(answer)) !== null) {
    const ids = match[1]
      .split(',')
      .map((part) => Number(part.replace(/[^0-9]/g, '')))
      .filter((n) => Number.isInteger(n) && n > 0);
    for (const id of ids) {
      if (sourceMap.has(id)) verifiedCitations.add(id);
      else invalidCitations.add(id);
    }
  }

  // When valid citations exist, scope fact verification strictly to the cited sources
  const citedTexts =
    verifiedCitations.size > 0
      ? Array.from(verifiedCitations)
          .map((id) => sourceMap.get(id) ?? '')
          .join('\n')
          .toLowerCase()
      : combinedText;
  const citedDigits =
    verifiedCitations.size > 0 ? normalizeTextForDigits(citedTexts) : combinedDigits;

  const unsupportedClaims: string[] = [];

  // 2) Verify email addresses exist in cited sources
  const emails = Array.from(
    new Set(answer.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) ?? [])
  );
  for (const email of emails) {
    if (!citedTexts.includes(email.toLowerCase())) {
      unsupportedClaims.push(`Email not found in cited sources: ${email}`);
    }
  }

  // 3) Verify currency figures (₹, $, €, £, INR, Rs., USD, EUR, GBP) and percentages with word boundaries
  const moneyAndPct = Array.from(new Set(answer.match(CURRENCY_AND_PCT_RE) ?? []));
  for (const rawToken of moneyAndPct) {
    const numMatch = rawToken.match(/\d[\d,]*(?:\.\d{1,2})?/);
    if (!numMatch) continue;
    const isPct = rawToken.endsWith('%');
    const numericPart = numMatch[0].replace(/,/g, '');
    const found = isPct
      ? new RegExp(`(?<!\\d)${escapeRegExp(numericPart)}\\s*%`).test(citedDigits)
      : containsExactNumber(citedDigits, numericPart);
    if (!found) {
      unsupportedClaims.push(
        `${isPct ? 'Percentage' : 'Amount'} not found in cited sources: ${rawToken}`
      );
    }
  }

  // 4) Verify invoice/order codes (INV-1234) with word boundaries
  const invCodes = Array.from(new Set(answer.match(/\bINV[-#]?\d+\b/gi) ?? []));
  for (const code of invCodes) {
    const codeRe = new RegExp(`\\b${escapeRegExp(code.toLowerCase())}\\b`);
    if (!codeRe.test(citedTexts)) {
      unsupportedClaims.push(`ID not found in cited sources: ${code}`);
    }
  }

  // 5) Verify explicit dates mentioned in the answer
  const dates = Array.from(new Set(answer.match(DATE_RE) ?? []));
  for (const rawDate of dates) {
    const normDate = rawDate.toLowerCase().replace(/\s+/g, ' ').trim();
    if (!citedTexts.replace(/\s+/g, ' ').includes(normDate)) {
      unsupportedClaims.push(`Date not found in cited sources: ${rawDate}`);
    }
  }

  // 6) Verify bare prose quantities associated with key units (days, weeks, months, seats, users)
  const unitQuantities = new Set<string>();
  UNIT_QUANTITY_RE.lastIndex = 0;
  let unitMatch: RegExpExecArray | null;
  while ((unitMatch = UNIT_QUANTITY_RE.exec(answer)) !== null) {
    const numPart = unitMatch[1].replace(/,/g, '');
    const unitRaw = unitMatch[2].toLowerCase().replace(/s$/, '');
    const key = `${numPart} ${unitRaw}`;
    if (unitQuantities.has(key)) continue;
    unitQuantities.add(key);
    const unitPattern = new RegExp(`(?<!\\d)${escapeRegExp(numPart)}\\s+${unitRaw}s?\\b`, 'i');
    if (!unitPattern.test(citedDigits)) {
      unsupportedClaims.push(`Quantity not found in cited sources: ${unitMatch[0]}`);
    }
  }

  const totalChecks =
    verifiedCitations.size +
    invalidCitations.size +
    emails.length +
    moneyAndPct.length +
    invCodes.length +
    dates.length +
    unitQuantities.size;
  const failedChecks = invalidCitations.size + unsupportedClaims.length;

  let status: VerificationStatus = 'verified';
  if (totalChecks === 0) {
    status = 'unverified';
  } else if (invalidCitations.size > 0 || unsupportedClaims.length >= 2) {
    status = 'warning';
  } else if (
    unsupportedClaims.length === 1 ||
    (verifiedCitations.size === 0 && sources.length > 0 && answer.length > 60)
  ) {
    status = 'partial';
  }

  const faithfulnessScore =
    totalChecks === 0
      ? 50
      : Math.max(0, Math.min(100, Math.round(((totalChecks - failedChecks) / totalChecks) * 100)));

  return {
    status,
    faithfulnessScore,
    verifiedCitations: Array.from(verifiedCitations).sort((a, b) => a - b),
    invalidCitations: Array.from(invalidCitations).sort((a, b) => a - b),
    unsupportedClaims: unsupportedClaims.slice(0, 5),
  };
}
