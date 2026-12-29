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

const NUMBER_PATTERN = String.raw`\d+(?:,\d+)*(?:\.\d+)?`;
const CURRENCY_AND_PCT_RE = new RegExp(
  String.raw`(?<![\p{L}\p{N}_.+-])(?:(?<sign>[+-]?)(?<currency>[₹$€£]|INR|Rs\.?|USD|EUR|GBP)\s*(?<amount>[+-]?${NUMBER_PATTERN})(?![\p{L}\p{N}_]|[.,]\d)|(?<percent>[+-]?${NUMBER_PATTERN})\s*%)`,
  'giu'
);
const UNIT_QUANTITY_RE = new RegExp(
  String.raw`(?<![\p{L}\p{N}_.,+-])([+-]?${NUMBER_PATTERN})\s+(days?|weeks?|months?|seats?|users?)\b`,
  'giu'
);

const CURRENCY_ALIASES: Record<string, string> = {
  '₹': 'inr',
  rs: 'inr',
  'rs.': 'inr',
  $: 'usd',
  '€': 'eur',
  '£': 'gbp',
};
const EMAIL_RE = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normalizeNumber(token: string): string {
  const negative = token.startsWith('-');
  const [whole, fraction = ''] = token.replace(/^[+-]|,/g, '').split('.');
  const digits = whole.replace(/^0+(?=\d)/, '');
  const decimals = fraction.replace(/0+$/, '');
  const sign = negative && (digits !== '0' || decimals) ? '-' : '';
  return `${sign}${digits}${decimals ? `.${decimals}` : ''}`;
}

function extractAmounts(text: string): Map<string, string> {
  const amounts = new Map<string, string>();
  for (const match of text.matchAll(CURRENCY_AND_PCT_RE)) {
    const { sign, currency, amount, percent } = match.groups!;
    if (percent) {
      amounts.set(`%:${normalizeNumber(percent)}`, match[0]);
    } else {
      const marker = currency.toLowerCase();
      const unit = CURRENCY_ALIASES[marker] ?? marker;
      amounts.set(`${unit}:${normalizeNumber(sign + amount)}`, match[0]);
    }
  }
  return amounts;
}

function extractQuantities(text: string): Map<string, string> {
  const quantities = new Map<string, string>();
  for (const [raw, amount, unit] of text.matchAll(UNIT_QUANTITY_RE)) {
    quantities.set(`${normalizeNumber(amount)} ${unit.toLowerCase().replace(/s$/, '')}`, raw);
  }
  return quantities;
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

  // 1) Validate inline [Source #N], [Source #1, #2], and CJK-bracketed 【Source #N】 references
  const citeRe = /[\[【]Source\s*#?(\d+(?:\s*,\s*#?\d+)*)[\]】]/gi;
  const verifiedCitations = new Set<number>();
  const invalidCitations = new Set<number>();
  let match: RegExpExecArray | null;
  while ((match = citeRe.exec(answer)) !== null) {
    const ids = match[1]
      .split(',')
      .map((part) => Number(part.replace(/[^0-9]/g, '')))
      .filter(Number.isInteger);
    for (const id of ids) {
      if (Number.isSafeInteger(id) && id > 0 && sourceMap.has(id)) verifiedCitations.add(id);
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
  const unsupportedClaims: string[] = [];

  // 2) Verify email addresses exist in cited sources
  const emails = new Set(answer.toLowerCase().match(EMAIL_RE) ?? []);
  const citedEmails = new Set(citedTexts.match(EMAIL_RE) ?? []);
  for (const email of emails) {
    if (!citedEmails.has(email)) {
      unsupportedClaims.push(`Email not found in cited sources: ${email}`);
    }
  }

  // 3) Verify currency figures (₹, $, €, £, INR, Rs., USD, EUR, GBP) and percentages with word boundaries
  const moneyAndPct = extractAmounts(answer);
  const citedMoneyAndPct = extractAmounts(citedTexts);
  for (const [key, rawToken] of moneyAndPct) {
    if (!citedMoneyAndPct.has(key)) {
      unsupportedClaims.push(
        `${key.startsWith('%:') ? 'Percentage' : 'Amount'} not found in cited sources: ${rawToken}`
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
  const unitQuantities = extractQuantities(answer);
  const citedQuantities = extractQuantities(citedTexts);
  for (const [key, rawToken] of unitQuantities) {
    if (!citedQuantities.has(key)) {
      unsupportedClaims.push(`Quantity not found in cited sources: ${rawToken}`);
    }
  }

  const totalChecks =
    verifiedCitations.size +
    invalidCitations.size +
    emails.size +
    moneyAndPct.size +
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
