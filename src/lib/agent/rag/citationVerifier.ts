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

export type ClaimSupportStatus = 'supported' | 'weak' | 'unsupported' | 'uncited';

export interface ClaimVerificationItem {
  claim: string;
  citedSourceIds: number[];
  invalidSourceIds: number[];
  status: ClaimSupportStatus;
  tokenOverlapPercent: number;
  reasons: string[];
}

export interface ClaimVerificationReport {
  totalClaims: number;
  supportedClaims: number;
  unsupportedClaimCount: number;
  uncitedClaimCount: number;
  supportedClaimRatio: number;
  claims: ClaimVerificationItem[];
}

const CLAIM_STOP_WORDS = new Set([
  'the',
  'and',
  'for',
  'that',
  'this',
  'with',
  'from',
  'have',
  'has',
  'are',
  'was',
  'were',
  'will',
  'can',
  'may',
  'not',
  'but',
  'its',
  'our',
  'your',
  'their',
  'about',
  'into',
  'also',
  'only',
  'more',
  'than',
  'source',
  'sources',
  'per',
  'based',
  'according',
]);

function extractContentTokens(text: string): Set<string> {
  const tokens = new Set<string>();
  const clean = text.toLowerCase().replace(/[\[【]source\s*#?[\d,\s#]+[\]】]/gi, ' ');
  for (const raw of clean.match(/[a-z0-9]{3,}/g) ?? []) {
    if (!CLAIM_STOP_WORDS.has(raw)) tokens.add(raw);
  }
  return tokens;
}

const NEGATION_CUE_RE =
  /\b(?:not|never|no|none|neither|without|cannot|can't|won't|don't|doesn't|didn't|isn't|aren't|wasn't|weren't|unavailable|non-refundable|nonrefundable|excluded|unsupported|prohibited|denied|disabled)\b/i;

function splitSourceSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 10);
}

/**
 * Lightweight zero-token contradiction heuristic: flags cited claims whose lexical
 * content strongly matches a source sentence (>= 50% overlap) while disagreeing on
 * explicit negation / unavailability cues.
 */
export function hasNegationContradiction(claim: string, sourceText: string): boolean {
  const claimTokens = extractContentTokens(claim);
  if (claimTokens.size < 2) return false;
  const claimNegated = NEGATION_CUE_RE.test(claim);

  for (const sentence of splitSourceSentences(sourceText)) {
    const sentTokens = extractContentTokens(sentence);
    if (sentTokens.size < 2) continue;
    let shared = 0;
    for (const tok of claimTokens) {
      if (sentTokens.has(tok)) shared += 1;
    }
    const overlap = shared / claimTokens.size;
    if (overlap >= 0.5 && NEGATION_CUE_RE.test(sentence) !== claimNegated) {
      return true;
    }
  }
  return false;
}

function splitAnswerClaims(answer: string): string[] {
  const withoutCode = answer.replace(/```[\s\S]*?```/g, '\n');
  const lines = withoutCode
    .split(/\r?\n+/)
    .map((l) => l.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '').trim())
    .filter((l) => l.length >= 18 && !l.startsWith('#') && !l.startsWith('|---'));

  const claims: string[] = [];
  for (const line of lines) {
    const sentences = line
      .split(/(?<=[.!?])\s+(?=[A-Z0-9"'])/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 18);
    if (sentences.length > 0) {
      claims.push(...sentences);
    } else {
      claims.push(line);
    }
  }
  return claims.slice(0, 20);
}

/**
 * Claim-level citation verifier (deterministic, 0 LLM tokens).
 * Checks EACH sentence/claim individually against ONLY the `[Source #N]` chunk(s)
 * attached to that claim — catching cross-source citation mismatches where both
 * Source #1 and #2 are valid, but a fact from #2 is misattributed to #1.
 */
export function verifyAnswerClaimLevel(
  answer: string,
  sources: Array<{ id: number; text: string }>
): ClaimVerificationReport {
  const sourceMap = new Map(sources.map((s) => [s.id, s.text]));
  const rawClaims = splitAnswerClaims(answer);
  if (rawClaims.length === 0) {
    return {
      totalClaims: 0,
      supportedClaims: 0,
      unsupportedClaimCount: 0,
      uncitedClaimCount: 0,
      supportedClaimRatio: 0,
      claims: [],
    };
  }

  const citeRe = /[\[【]Source\s*#?(\d+(?:\s*,\s*#?\d+)*)[\]】]/gi;
  const claims: ClaimVerificationItem[] = rawClaims.map((claim) => {
    const citedValid = new Set<number>();
    const citedInvalid = new Set<number>();
    let match: RegExpExecArray | null;
    citeRe.lastIndex = 0;
    while ((match = citeRe.exec(claim)) !== null) {
      const ids = match[1]
        .split(',')
        .map((part) => Number(part.replace(/[^0-9]/g, '')))
        .filter(Number.isInteger);
      for (const id of ids) {
        if (Number.isSafeInteger(id) && id > 0 && sourceMap.has(id)) citedValid.add(id);
        else citedInvalid.add(id);
      }
    }

    const claimTokens = extractContentTokens(claim);
    const scopeText =
      citedValid.size > 0
        ? Array.from(citedValid)
            .map((id) => sourceMap.get(id) ?? '')
            .join('\n')
        : '';
    const scopeLower = scopeText.toLowerCase();

    if (citedValid.size === 0 && citedInvalid.size === 0) {
      return {
        claim,
        citedSourceIds: [],
        invalidSourceIds: [],
        status: 'uncited',
        tokenOverlapPercent: 0,
        reasons: ['No inline [Source #N] citation attached to this claim.'],
      };
    }

    if (citedInvalid.size > 0 && citedValid.size === 0) {
      return {
        claim,
        citedSourceIds: [],
        invalidSourceIds: Array.from(citedInvalid).sort((a, b) => a - b),
        status: 'unsupported',
        tokenOverlapPercent: 0,
        reasons: [`References non-existent source(s): #${Array.from(citedInvalid).join(', #')}`],
      };
    }

    const reasons: string[] = [];
    if (citedInvalid.size > 0) {
      reasons.push(`Invalid citation ID(s): #${Array.from(citedInvalid).join(', #')}`);
    }

    // Strict factual token check scoped strictly to THIS claim's cited source(s)
    const claimAmounts = extractAmounts(claim);
    const scopeAmounts = extractAmounts(scopeLower);
    let factMismatch = false;
    for (const [key, rawToken] of claimAmounts) {
      if (!scopeAmounts.has(key)) {
        factMismatch = true;
        reasons.push(`Amount/percent missing from cited source: ${rawToken}`);
      }
    }

    const claimQuantities = extractQuantities(claim);
    const scopeQuantities = extractQuantities(scopeLower);
    for (const [key, rawToken] of claimQuantities) {
      if (!scopeQuantities.has(key)) {
        factMismatch = true;
        reasons.push(`Quantity missing from cited source: ${rawToken}`);
      }
    }

    const claimDates = Array.from(new Set(claim.match(DATE_RE) ?? []));
    const scopeCompact = scopeLower.replace(/\s+/g, ' ');
    for (const rawDate of claimDates) {
      if (!scopeCompact.includes(rawDate.toLowerCase().replace(/\s+/g, ' ').trim())) {
        factMismatch = true;
        reasons.push(`Date missing from cited source: ${rawDate}`);
      }
    }

    const sourceTokens = extractContentTokens(scopeText);
    let overlapCount = 0;
    for (const tok of claimTokens) {
      if (sourceTokens.has(tok)) overlapCount += 1;
    }
    const overlapPct =
      claimTokens.size > 0 ? Math.round((overlapCount / claimTokens.size) * 100) : 100;

    const contradictionDetected = hasNegationContradiction(claim, scopeText);
    if (contradictionDetected) {
      reasons.push('Possible contradiction: negation/availability mismatch with cited source.');
    }

    let status: ClaimSupportStatus = 'supported';
    if (factMismatch || citedInvalid.size > 0 || contradictionDetected) {
      status = 'unsupported';
    } else if (overlapPct < 25) {
      status = 'unsupported';
      reasons.push(`Low lexical support in cited source (${overlapPct}% token overlap).`);
    } else if (overlapPct < 45) {
      status = 'weak';
      reasons.push(`Partial lexical support in cited source (${overlapPct}% token overlap).`);
    }

    return {
      claim,
      citedSourceIds: Array.from(citedValid).sort((a, b) => a - b),
      invalidSourceIds: Array.from(citedInvalid).sort((a, b) => a - b),
      status,
      tokenOverlapPercent: overlapPct,
      reasons,
    };
  });

  const supportedClaims = claims.filter((c) => c.status === 'supported').length;
  const unsupportedClaimCount = claims.filter((c) => c.status === 'unsupported').length;
  const uncitedClaimCount = claims.filter((c) => c.status === 'uncited').length;
  const citedCount = claims.length - uncitedClaimCount;

  return {
    totalClaims: claims.length,
    supportedClaims,
    unsupportedClaimCount,
    uncitedClaimCount,
    supportedClaimRatio: citedCount > 0 ? Math.round((supportedClaims / citedCount) * 100) : 0,
    claims,
  };
}
