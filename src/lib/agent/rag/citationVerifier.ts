export type VerificationStatus = 'verified' | 'partial' | 'warning';

export interface CitationVerificationResult {
  status: VerificationStatus;
  faithfulnessScore: number;
  verifiedCitations: number[];
  invalidCitations: number[];
  unsupportedClaims: string[];
}

/**
 * Post-generation citation & fact faithfulness verifier (deterministic, 0 LLM tokens).
 * Checks that every cited `[Source #N]`, email, currency amount, and invoice ID in the
 * assistant answer actually appears inside the retrieved source chunks.
 */
export function verifyAnswerCitations(
  answer: string,
  sources: Array<{ id: number; text: string }>
): CitationVerificationResult {
  const validIds = new Set(sources.map((s) => s.id));
  const combinedText = sources.map((s) => s.text).join('\n').toLowerCase();
  const normalizedDigits = combinedText.replace(/[,\s]/g, '');

  // 1) Validate inline [Source #N] references
  const citeRe = /\[Source #(\d+)\]/g;
  const verifiedCitations = new Set<number>();
  const invalidCitations = new Set<number>();
  let match: RegExpExecArray | null;
  while ((match = citeRe.exec(answer)) !== null) {
    const id = Number(match[1]);
    if (validIds.has(id)) verifiedCitations.add(id);
    else invalidCitations.add(id);
  }

  const unsupportedClaims: string[] = [];

  // 2) Verify email addresses mentioned in the answer exist in sources
  const emails = answer.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) ?? [];
  for (const email of Array.from(new Set(emails))) {
    if (!combinedText.includes(email.toLowerCase())) {
      unsupportedClaims.push(`Email not found in sources: ${email}`);
    }
  }

  // 3) Verify explicit currency figures mentioned in the answer exist in sources
  const moneyMatches = answer.match(/[₹$€£]\s?\d[\d,]*(?:\.\d{1,2})?/g) ?? [];
  for (const rawMoney of Array.from(new Set(moneyMatches))) {
    const numberPart = rawMoney.replace(/[₹$€£,\s]/g, '');
    if (numberPart && !normalizedDigits.includes(numberPart)) {
      unsupportedClaims.push(`Amount not found in sources: ${rawMoney}`);
    }
  }

  // 4) Verify invoice/order codes (INV-1234) exist in sources
  const invCodes = answer.match(/\bINV[-#]?\d+\b/gi) ?? [];
  for (const code of Array.from(new Set(invCodes))) {
    if (!combinedText.includes(code.toLowerCase())) {
      unsupportedClaims.push(`ID not found in sources: ${code}`);
    }
  }

  const totalChecks =
    verifiedCitations.size + invalidCitations.size + emails.length + moneyMatches.length + invCodes.length;
  const failedChecks = invalidCitations.size + unsupportedClaims.length;

  let status: VerificationStatus = 'verified';
  if (invalidCitations.size > 0 || unsupportedClaims.length >= 2) status = 'warning';
  else if (unsupportedClaims.length === 1 || (verifiedCitations.size === 0 && sources.length > 0 && answer.length > 60)) {
    status = 'partial';
  }

  const faithfulnessScore =
    totalChecks === 0
      ? 90
      : Math.max(20, Math.min(100, Math.round(((totalChecks - failedChecks) / totalChecks) * 100)));

  return {
    status,
    faithfulnessScore,
    verifiedCitations: Array.from(verifiedCitations).sort((a, b) => a - b),
    invalidCitations: Array.from(invalidCitations).sort((a, b) => a - b),
    unsupportedClaims: unsupportedClaims.slice(0, 5),
  };
}
