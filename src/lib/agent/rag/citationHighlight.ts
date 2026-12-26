export interface HighlightSegment {
  text: string;
  matched: boolean;
}

const HIGHLIGHT_STOP_WORDS = new Set([
  'the',
  'is',
  'at',
  'and',
  'or',
  'of',
  'to',
  'in',
  'for',
  'with',
  'by',
  'as',
  'from',
  'that',
  'this',
  'are',
  'was',
  'were',
  'what',
  'when',
  'where',
  'who',
  'how',
  'why',
  'give',
  'tell',
  'show',
  'find',
  'me',
  'about',
  'all',
  'any',
  'your',
  'our',
  'their',
]);

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Splits a source chunk into safe plain/highlighted spans without HTML injection.
 * Highlights query terms plus detected emails, amounts, and invoice IDs when relevant.
 */
export function buildHighlightSegments(
  sourceText: string,
  query: string,
  matchedTerms: string[] = []
): HighlightSegment[] {
  if (!sourceText) return [];

  const tokens = new Set<string>();
  for (const w of query.toLowerCase().split(/[^a-z0-9@._-]+/)) {
    if (w.length >= 3 && !HIGHLIGHT_STOP_WORDS.has(w)) tokens.add(w);
  }
  for (const t of matchedTerms) {
    const cleaned = t.replace(/^[~≈#]/, '').toLowerCase();
    if (cleaned.length >= 3 && !['coverage', 'full-doc', 'overview'].includes(cleaned)) {
      tokens.add(cleaned);
    }
  }

  const patterns: string[] = Array.from(tokens)
    .slice(0, 12)
    .map((tok) => `\\b${escapeRegExp(tok)}\\b`);
  if (/\b(?:email|mail|contact|issuer|sender)\b/i.test(query)) {
    patterns.push('[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}');
  }
  if (/\b(?:total|amount|price|cost|due|fee|payment|rate)\b/i.test(query)) {
    patterns.push('[₹$€£]\\s*\\d[\\d,.]*');
  }
  if (/\b(?:invoice|order|ref|id)\b/i.test(query)) {
    patterns.push('\\bINV[-#\\s]?\\d+\\b');
  }

  if (patterns.length === 0) return [{ text: sourceText, matched: false }];

  const regex = new RegExp(`(${patterns.join('|')})`, 'gi');
  const parts = sourceText.split(regex);
  const testRegex = new RegExp(`^(?:${patterns.join('|')})$`, 'i');

  return parts
    .filter((p) => p.length > 0)
    .map((text) => ({
      text,
      matched: testRegex.test(text),
    }));
}
