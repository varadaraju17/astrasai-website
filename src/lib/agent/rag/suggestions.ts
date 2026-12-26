import { analyzeStructuredSnippet } from '@/lib/agent/skills/ragEngine';

export interface SuggestionDocInput {
  name: string;
  text: string;
}

const HEADING_SKIP_RE =
  /^(?:table\s+of\s+contents|page\s+\d+|section\s+\d+|index|from|to|bill\s+to|ship\s+to|suite\b|street\b|road\b|address\b|demo\s*[-–]|---+|===+|\|)/i;

const ADDRESS_LINE_RE =
  /\b(?:\d{1,5}[a-z]?-\d{2,6}|\d{5,6}|ave|blvd|road|rd|street|st|suite|floor)\b/i;

function cleanCandidateLine(raw: string): string {
  return raw
    .replace(/^#{1,6}\s*/, '')
    .replace(/^[-*•+]+\s+/, '')
    .replace(/^\d+[.)]\s+/, '')
    .replace(/\*\*/g, '')
    .replace(/:\s*$/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function toNaturalQuestion(heading: string): string {
  const lower = heading.toLowerCase();
  if (lower.includes('summary') || lower.includes('overview')) {
    return `Give me the ${heading}`;
  }
  if (
    /\b(?:elements|features|steps|options|items|terms|policies|sections|components|metrics|benefits|requirements|risks)\b/.test(
      lower
    )
  ) {
    return `What are the ${heading}?`;
  }
  if (/\b(?:pricing|cost|fees|budget|payment|schedule|timeline|deadline)\b/.test(lower)) {
    return `Explain the ${heading}`;
  }
  return `Tell me about ${heading}`;
}

/**
 * Generates clean, natural, document-aware question suggestions entirely
 * client-side (0 LLM tokens). Strips Markdown bullets/bolding, detects tables,
 * emails, currency amounts, and dates, and avoids raw "Tell me about - ..." bugs.
 */
export function buildDocumentSuggestions(
  docs: SuggestionDocInput[],
  askedQueries: string[] = [],
  limit = 6
): string[] {
  if (docs.length === 0) return [];

  const askedSet = new Set(askedQueries.map((q) => q.trim().toLowerCase()));
  const suggestions: string[] = [];
  const seen = new Set<string>();

  const pushUnique = (q: string) => {
    const clean = q.trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    if (seen.has(key) || askedSet.has(key)) return;
    seen.add(key);
    suggestions.push(clean);
  };

  // 1) Structured CSV / TSV / semicolon table suggestions
  for (const doc of docs) {
    const tableInfo = analyzeStructuredSnippet(doc.text);
    if (tableInfo) {
      for (const s of tableInfo.starterQuestions) pushUnique(s);
    }
  }

  // 2) Clean Markdown/prose headings (never raw bullets or key: value rows)
  const combined = docs.map((d) => d.text).join('\n\n');
  for (const rawLine of combined.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    // Skip bullet lines and "Key: Value" attribute rows
    if (/^[-*•+]\s+/.test(trimmed) || /^[^:]{1,35}:\s+.+$/.test(trimmed)) continue;
    const cleaned = cleanCandidateLine(trimmed);
    if (cleaned.length < 5 || cleaned.length > 52) continue;
    if (HEADING_SKIP_RE.test(cleaned) || ADDRESS_LINE_RE.test(cleaned)) continue;
    if (cleaned.includes(',') || cleaned.includes(';') || cleaned.includes('|')) continue;
    if (cleaned.endsWith('.') || cleaned.split(/\s+/).length > 7) continue;

    pushUnique(toNaturalQuestion(cleaned));
    if (suggestions.length >= 4) break;
  }

  // 3) Smart entity-aware follow-up suggestions
  if (/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i.test(combined)) {
    pushUnique('What contact emails are listed?');
  }
  if (/[₹$€£]\s*\d/.test(combined)) {
    pushUnique('List all prices, totals, and fees');
  }
  if (/\b(?:20\d{2}|deadline|due\s+within|due\s+date)\b/i.test(combined)) {
    pushUnique('What dates or deadlines are mentioned?');
  }

  // 4) Always ensure a helpful holistic summary option
  pushUnique('Summarize the key points');
  if (docs.length >= 2) {
    pushUnique('Compare the key details across all documents');
  }

  return suggestions.slice(0, limit);
}
