import type { ClaimEvidenceItem, ClaimEvidenceResult } from '@/lib/agent/types';

function splitSentences(text: string): string[] {
  return text
    .replace(/\s+/g, ' ')
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 18 && s.length <= 500);
}

function classifySentence(sentence: string): {
  category: ClaimEvidenceItem['category'];
  checkable: boolean;
  signals: string[];
} {
  const signals: string[] = [];
  const hasUrgency =
    /\b(breaking|urgent|shocking|guaranteed|100%|share before deleted|secret)\b/i.test(sentence);
  if (hasUrgency) signals.push('High-urgency / emotional framing — verify independently.');

  const hasAnonSource =
    /\b(sources say|experts claim|people are saying|rumor|reportedly|leaked)\b/i.test(sentence);
  if (hasAnonSource) signals.push('Anonymous or unattributed source wording.');

  if (
    /\b\d+(?:\.\d+)?\s*(?:%|percent|million|billion|crore|lakh|usd|inr|rs\.?|₹|\$)/i.test(sentence)
  ) {
    signals.push('Contains a quantitative figure or financial statistic.');
    return { category: 'statistic', checkable: true, signals };
  }
  if (
    /\b(?:20\d{2}|19\d{2}|january|february|march|april|may|june|july|august|september|october|november|december)\b/i.test(
      sentence
    )
  ) {
    signals.push('References a specific date or time period.');
    return { category: 'date_event', checkable: true, signals };
  }
  if (/\b(according to|announced|confirmed|stated|published|study|report)\b/i.test(sentence)) {
    signals.push('Attributes a statement to an external source — check the primary document.');
    return { category: 'attribution', checkable: true, signals };
  }
  if (/\b(ban|banned|law|policy|government|rbi|sebi|fda|who|mandate|tax|rule)\b/i.test(sentence)) {
    signals.push('Policy or regulatory assertion — check the official circular.');
    return { category: 'policy_claim', checkable: true, signals };
  }
  return { category: 'assertion', checkable: hasUrgency || hasAnonSource, signals };
}

function buildVerificationLinks(quote: string): Array<{ label: string; url: string }> {
  const query = encodeURIComponent(quote.slice(0, 140));
  return [
    {
      label: 'Google Fact Check Explorer',
      url: `https://toolbox.google.com/factcheck/explorer/search/${query}`,
    },
    { label: 'Primary Web Search', url: `https://www.google.com/search?q=${query}` },
    { label: 'Google Scholar Check', url: `https://scholar.google.com/scholar?q=${query}` },
  ];
}

/**
 * Deterministic zero-token Claim Evidence Kit. Extracts exact verbatim quotes
 * and verification links WITHOUT making factual truth verdicts.
 */
export function buildClaimEvidenceKit(
  rawText: string,
  sourceLabel = 'Pasted text / transcript'
): ClaimEvidenceResult {
  const cleaned = rawText.trim().slice(0, 20_000);
  const sentences = splitSentences(cleaned);

  const claims: ClaimEvidenceItem[] = [];
  for (const sentence of sentences) {
    const { category, checkable, signals } = classifySentence(sentence);
    if (!checkable && claims.length >= 3) continue;
    claims.push({
      quote: sentence,
      category,
      checkable,
      verificationLinks: buildVerificationLinks(sentence),
      signals:
        signals.length > 0 ? signals : ['General statement — confirm against primary sources.'],
    });
    if (claims.length >= 12) break;
  }

  return {
    sourceLabel: sourceLabel.slice(0, 100),
    inputCharCount: cleaned.length,
    claims,
    disclaimer:
      'Claim Evidence Kit extracts exact quotes and verification links only. It does NOT issue automated truth verdicts — always verify primary sources directly.',
  };
}
