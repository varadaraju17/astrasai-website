const FOLLOW_UP_RE =
  /^(?:and|also|its|their|his|her|it|that|those|these|what\s+about|how\s+about|tell\s+me\s+more(?:\s+about)?|more\s+on)\b/i;

const PRONOUN_RE = /\b(?:it|its|that|this|those|these|them|their|same)\b/i;

/**
 * Lightweight standalone query rewriter running 100% locally (0 LLM tokens).
 * Expands short follow-ups like "and the due date?" or "its email?" using the
 * previous user question so retrieval stays anchored across turns.
 */
export function rewriteFollowUpQuery(
  currentQuery: string,
  previousUserQueries: string[]
): { rewritten: string; didRewrite: boolean } {
  const q = currentQuery.trim();
  const prev = previousUserQueries[previousUserQueries.length - 1]?.trim() ?? '';
  if (!prev || prev.toLowerCase() === q.toLowerCase()) {
    return { rewritten: q, didRewrite: false };
  }

  const wordCount = q.split(/\s+/).length;
  const needsContext =
    (FOLLOW_UP_RE.test(q) && wordCount <= 7) || (PRONOUN_RE.test(q) && wordCount <= 5);

  if (!needsContext) {
    return { rewritten: q, didRewrite: false };
  }

  // Keep the previous anchor concise so BM25 doesn't dilute the new question
  const anchor = prev.slice(0, 90);
  return { rewritten: `${q} (context: ${anchor})`, didRewrite: true };
}

const DOMAIN_EXPANSIONS: Array<{ pattern: RegExp; additions: string[] }> = [
  { pattern: /\b(?:paid|billing|charge|spend)\b/i, additions: ['allow_paid_inference', 'free'] },
  { pattern: /\b(?:region|datacenter|location)\b/i, additions: ['asia-south1', 'mumbai'] },
  {
    pattern: /\b(?:internal\s+secret|secret\s+protection|backend\s+auth)\b/i,
    additions: ['x-internal-secret'],
  },
];

/**
 * Deterministic zero-token domain query expander for short technical questions.
 */
export function expandDomainQuery(query: string): { expanded: string; addedTerms: string[] } {
  const q = query.trim();
  if (!q) return { expanded: q, addedTerms: [] };
  const addedTerms: string[] = [];
  const lower = q.toLowerCase();
  for (const rule of DOMAIN_EXPANSIONS) {
    if (rule.pattern.test(q)) {
      for (const term of rule.additions) {
        if (!lower.includes(term) && !addedTerms.includes(term)) {
          addedTerms.push(term);
        }
      }
    }
  }
  return addedTerms.length > 0
    ? { expanded: `${q} ${addedTerms.join(' ')}`, addedTerms }
    : { expanded: q, addedTerms: [] };
}
