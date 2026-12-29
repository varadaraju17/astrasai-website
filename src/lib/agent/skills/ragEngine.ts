export interface RagChunk {
  id: number;
  label: string;
  text: string;
  heading?: string;
}

export interface RankedRagChunk extends RagChunk {
  score: number;
  matchedTerms: string[];
}

export type RagRetrievalMode = 'hybrid' | 'lexical' | 'fuzzy' | 'entity' | 'overview' | 'none';

export interface RagRetrievalResult {
  chunks: RankedRagChunk[];
  mode: RagRetrievalMode;
  signals: string[];
  structuredNote?: string;
}

export interface StructuredTableInfo {
  delimiter: ',' | ';' | '\t';
  headers: string[];
  rowCount: number;
  starterQuestions: string[];
}

const STOP_WORDS = new Set([
  'the',
  'is',
  'at',
  'which',
  'on',
  'a',
  'an',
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
  'it',
  'are',
  'be',
  'was',
  'were',
  'have',
  'has',
  'had',
  'do',
  'does',
  'did',
  'can',
  'could',
  'will',
  'would',
  'should',
  'what',
  'when',
  'where',
  'who',
  'how',
  'why',
  'your',
  'my',
  'our',
  'their',
  'about',
  'into',
  'than',
  'then',
  'there',
  'give',
  'me',
  'us',
  'show',
  'find',
  'get',
  'tell',
  'please',
  'list',
  'all',
  'any',
  'some',
  'much',
  'many',
  'document',
  'file',
  'doc',
  'pdf',
  'csv',
  'excel',
  'data',
  'sheet',
  'text',
  'its',
  'also',
  'just',
  'like',
  'need',
  'want',
  'know',
  'here',
  'help',
]);

const SYNONYM_GROUPS: string[][] = [
  ['issuer', 'sender', 'seller', 'vendor', 'merchant', 'supplier', 'from', 'billed'],
  ['recipient', 'client', 'customer', 'buyer', 'receiver', 'billto'],
  ['email', 'mail', 'contact', 'reach', 'support'],
  ['phone', 'mobile', 'tel', 'telephone', 'whatsapp', 'call'],
  [
    'price',
    'cost',
    'rate',
    'fee',
    'charge',
    'amount',
    'total',
    'due',
    'billing',
    'bill',
    'pay',
    'payment',
    'balance',
  ],
  ['date', 'deadline', 'due', 'issued', 'created', 'schedule', 'timeline', 'expiry', 'expiration'],
  ['address', 'location', 'office', 'city', 'street', 'suite', 'zip', 'pin'],
  ['invoice', 'inv', 'receipt', 'bill', 'order', 'reference', 'ref', 'po'],
  ['policy', 'term', 'condition', 'clause', 'rule', 'agreement', 'terms'],
  ['refund', 'return', 'cancel', 'cancellation', 'credit', 'reimbursement'],
  [
    'error',
    'fail',
    'failed',
    'failure',
    'issue',
    'bug',
    'warning',
    'problem',
    'status',
    'code',
    'sync',
  ],
  ['success', 'passed', 'completed', 'ok', 'resolved', 'sent'],
  ['salary', 'compensation', 'ctc', 'wage', 'stipend', 'payout'],
  ['late', 'overdue', 'penalty', 'interest', 'delay'],
  [
    'paid',
    'billing',
    'inference',
    'allow_paid_inference',
    'spend',
    'cost',
    'free',
    'pay',
    'budget',
  ],
  ['blocked', 'block', 'deny', 'denied', 'reject', 'disabled', 'false', 'prevent', 'guard', 'lock'],
  ['region', 'asia-south1', 'south1', 'mumbai', 'datacenter', 'location', 'zone', 'cloudrun'],
  ['backend', 'fastapi', 'uvicorn', 'server', 'service', 'cloud'],
  ['secret', 'x-internal-secret', 'token', 'header', 'auth', 'key', 'hmac', 'credential'],
  ['protection', 'protect', 'security', 'validate', 'verify', 'enforce', '403', '503'],
];

const SYNONYM_MAP = (() => {
  const map = new Map<string, string[]>();
  for (const group of SYNONYM_GROUPS) {
    const stemmed = group.map(stemWord);
    for (const term of stemmed) {
      const others = stemmed.filter((t) => t !== term);
      const existing = map.get(term) ?? [];
      map.set(term, Array.from(new Set([...existing, ...others])));
    }
  }
  return map;
})();

const SUMMARY_INTENT_RE =
  /\b(?:summari[sz]e|summary|overview|key\s+points?|main\s+points?|highlights?|takeaways?|gist|tl;?dr|explain|details?|what\s+is\s+this|tell\s+me\s+(?:everything|more)|all\s+(?:info|details|rows|items)|insights?|breakdown|recap|analyze|analyse)\b/i;

const COUNT_INTENT_RE = /\b(?:how\s+many|count|number\s+of|total\s+rows|row\s+count|records?)\b/i;

const ENTITY_HINTS: Array<{ queryRe: RegExp; contentRe: RegExp; tag: string }> = [
  {
    queryRe: /\b(?:email|e-mail|mail|contact|reach|support)\b/i,
    contentRe: /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}|\b(?:email|contact|mail)\b/i,
    tag: 'email',
  },
  {
    queryRe: /\b(?:phone|mobile|tel|call|whatsapp|number)\b/i,
    contentRe: /(?:\+?\d[\d\s\-().]{7,}\d)|\b(?:phone|mobile|tel|whatsapp|call)\b/i,
    tag: 'phone',
  },
  {
    queryRe:
      /\b(?:price|cost|total|due|amount|fee|fees|rate|charge|bill|pay|payment|salary|budget|balance)\b/i,
    contentRe:
      /[₹$€£]\s*\d|\b\d+(?:[.,]\d{2})\b|\b(?:total|due|amount|price|cost|fee|payment|rate|inr|usd|eur|gbp)\b/i,
    tag: 'amount',
  },
  {
    queryRe: /\b(?:date|when|deadline|due|period|schedule|year|month|day|created|issued|expiry)\b/i,
    contentRe:
      /\b(?:20\d{2}|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|due|date|days?|weeks?|months?)\b/i,
    tag: 'date',
  },
  {
    queryRe:
      /\b(?:address|location|city|office|street|zip|pin|where|country|from|sender|issuer|vendor|company|recipient|client|customer|buyer)\b/i,
    contentRe:
      /\b(?:suite|street|st\.|road|rd\.|ave|avenue|floor|from:|to:|bill\s+to|city|zip|vic|az|india|belgium|usa|address|location|inc|ltd|pvt|cafe|corp)\b/i,
    tag: 'entity',
  },
  {
    queryRe: /\b(?:invoice|order|ref|reference|id|sku|po|number|no)\b/i,
    contentRe: /\b(?:inv[-#\s]?\d+|order|invoice|ref|po|receipt|#\d+|\d{4,})\b/i,
    tag: 'id',
  },
  {
    queryRe: /\b(?:status|error|fail|failed|success|code|sync|audit|log)\b/i,
    contentRe: /\b(?:success|fail|failed|error|pending|status|sync|sent|200|400|404|500|code)\b/i,
    tag: 'status',
  },
];

function stemWord(word: string): string {
  if (word.length <= 3) return word;
  if (word.endsWith('ies') && word.length > 4) return `${word.slice(0, -3)}y`;
  if (word.endsWith('ing') && word.length > 5) return word.slice(0, -3);
  if (word.endsWith('tion') && word.length > 6) return word.slice(0, -4);
  if (word.endsWith('ed') && word.length > 4) return word.slice(0, -2);
  if (word.endsWith('es') && word.length > 4) return word.slice(0, -2);
  if (word.endsWith('s') && !word.endsWith('ss')) return word.slice(0, -1);
  return word;
}

function tokenizeRaw(input: string): string[] {
  const base = input
    .toLowerCase()
    .replace(/[^a-z0-9@._\-\s]/g, ' ')
    .split(/\s+/)
    .map((w) => w.replace(/^[._-]+|[._-]+$/g, ''))
    .filter((w) => w.length >= 2);

  const out: string[] = [];
  for (const w of base) {
    out.push(w);
    if (w.includes('_') || w.includes('-')) {
      for (const part of w.split(/[_-]+/)) {
        if (part.length >= 2 && part !== w) {
          out.push(part);
        }
      }
    }
  }
  return out;
}

function tokenize(input: string): string[] {
  return tokenizeRaw(input)
    .filter((w) => !STOP_WORDS.has(w))
    .map(stemWord);
}

/**
 * Fast bounded Damerau-Levenshtein (OSA) check for typo tolerance — treats
 * adjacent letter transpositions like "payemnt" -> "payment" or "reciept" -> "receipt"
 * as edit distance 1, and short-circuits early when distance exceeds maxDist.
 */
function editDistanceWithin(a: string, b: string, maxDist: number): boolean {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > maxDist) return false;
  let prevPrev: number[] | null = null;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const curr = new Array<number>(b.length + 1);
    curr[0] = i;
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      if (prevPrev && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        val = Math.min(val, prevPrev[j - 2] + 1);
      }
      curr[j] = val;
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > maxDist) return false;
    prevPrev = prev;
    prev = curr;
  }
  return prev[b.length] <= maxDist;
}

function countDelimiter(line: string, delim: ',' | ';' | '\t'): number {
  let count = 0;
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') inQuotes = !inQuotes;
    else if (!inQuotes && ch === delim) count += 1;
  }
  return count;
}

/**
 * Detects CSV, semicolon-CSV, or TSV tables and produces clean headers + row count
 * plus table-aware starter questions.
 */
export function analyzeStructuredSnippet(rawText: string): StructuredTableInfo | null {
  const lines = rawText
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return null;

  const candidates: Array<',' | ';' | '\t'> = [';', ',', '\t'];
  let bestDelim: ',' | ';' | '\t' | null = null;
  let bestHeaderCount = 0;

  for (const delim of candidates) {
    const firstCount = countDelimiter(lines[0], delim);
    if (firstCount < 1) continue;
    const sampleLines = lines.slice(1, Math.min(6, lines.length));
    const consistent = sampleLines.filter(
      (l) => countDelimiter(l, delim) >= Math.max(1, firstCount - 1)
    ).length;
    if (consistent >= Math.min(sampleLines.length, 2) || (lines.length === 2 && consistent === 1)) {
      if (firstCount > bestHeaderCount) {
        bestHeaderCount = firstCount;
        bestDelim = delim;
      }
    }
  }

  if (!bestDelim) return null;
  const headers = lines[0]
    .split(bestDelim)
    .map((h) => h.replace(/^"|"$/g, '').trim())
    .filter(Boolean)
    .slice(0, 12);
  const rowCount = lines.length - 1;
  const hasStatus = headers.some((h) => /status|code|result|error|sync|state/i.test(h));
  const starterQuestions = [
    `Summarize these ${rowCount} records`,
    hasStatus
      ? 'Highlight any errors, warnings, or status values'
      : `What are the key values across ${headers.slice(0, 3).join(', ')}?`,
    'How many rows and columns are listed?',
  ];

  return { delimiter: bestDelim, headers, rowCount, starterQuestions };
}

function splitProseIntoChunks(text: string, maxChunkChars: number, maxChunks = 80): RagChunk[] {
  const blocks = text
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean);

  const chunks: RagChunk[] = [];
  let buffer = '';
  let currentHeading: string | undefined;

  const flush = () => {
    const trimmed = buffer.trim();
    if (!trimmed) return;
    const id = chunks.length + 1;
    chunks.push({ id, label: `Source #${id}`, text: trimmed, heading: currentHeading });
    buffer = '';
  };

  for (const block of blocks) {
    const firstLine =
      block
        .split('\n')[0]
        ?.replace(/^#+\s*/, '')
        .trim() ?? '';
    const looksLikeHeading =
      firstLine.length >= 3 &&
      firstLine.length <= 60 &&
      !firstLine.endsWith('.') &&
      firstLine.split(/\s+/).length <= 8;

    if (block.length <= maxChunkChars) {
      if (buffer && buffer.length + block.length + 2 > maxChunkChars) {
        flush();
      }
      if (!buffer && looksLikeHeading) currentHeading = firstLine;
      buffer = buffer ? `${buffer}\n\n${block}` : block;
      if (chunks.length >= maxChunks) return chunks;
      continue;
    }

    flush();
    // Split oversized blocks cleanly by line or sentence — never mid-word or mid-email
    const segments = block.includes('\n')
      ? block
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean)
      : block
          .split(/(?<=[.!?])\s+/)
          .map((s) => s.trim())
          .filter(Boolean);

    let subBuf = '';
    let lastSegment = '';
    for (const seg of segments) {
      if (seg.length > maxChunkChars) {
        if (subBuf) {
          buffer = subBuf;
          flush();
          subBuf = '';
        }
        // Hard wrap only on whitespace boundaries for unusually long unbroken text
        let cursor = 0;
        while (cursor < seg.length && chunks.length < maxChunks) {
          let end = Math.min(seg.length, cursor + maxChunkChars);
          if (end < seg.length) {
            const spaceIdx = seg.lastIndexOf(' ', end);
            if (spaceIdx > cursor + Math.floor(maxChunkChars * 0.5)) end = spaceIdx;
          }
          const slice = seg.slice(cursor, end).trim();
          if (slice) {
            const id = chunks.length + 1;
            chunks.push({ id, label: `Source #${id}`, text: slice, heading: currentHeading });
          }
          cursor = end;
        }
        continue;
      }

      if (subBuf && subBuf.length + seg.length + 1 > maxChunkChars) {
        buffer = subBuf;
        flush();
        // Keep 1-segment overlap for continuity without duplicating huge lines
        subBuf = lastSegment && lastSegment.length <= 140 ? `${lastSegment}\n${seg}` : seg;
      } else {
        subBuf = subBuf ? `${subBuf}\n${seg}` : seg;
      }
      lastSegment = seg;
      if (chunks.length >= maxChunks) return chunks;
    }
    if (subBuf) {
      buffer = subBuf;
      flush();
    }
  }

  flush();
  return chunks.slice(0, maxChunks);
}

/**
 * Structure-aware chunker running entirely in the browser:
 * - CSV/TSV/semicolon tables split strictly on row boundaries with headers repeated on each chunk.
 * - Prose/PDF/Markdown splits cleanly on paragraphs, headings, lines, or sentences with overlap.
 */
export function chunkKnowledgeText(
  rawText: string,
  maxChunkChars = 620,
  maxChunks = 80
): RagChunk[] {
  const cleaned = rawText.replace(/\r\n/g, '\n').trim();
  if (!cleaned) return [];

  const tableInfo = analyzeStructuredSnippet(cleaned);
  if (tableInfo && cleaned.length > maxChunkChars) {
    const lines = cleaned
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    const header = lines[0];
    const chunks: RagChunk[] = [];
    let bodyLines: string[] = [];
    let currentLen = header.length + 1;

    const flushRows = () => {
      if (bodyLines.length === 0) return;
      const id = chunks.length + 1;
      chunks.push({
        id,
        label: `Source #${id}`,
        heading: `Rows (cols: ${tableInfo.headers.slice(0, 4).join(', ')})`,
        text: `${header}\n${bodyLines.join('\n')}`,
      });
      bodyLines = [];
      currentLen = header.length + 1;
    };

    for (let i = 1; i < lines.length && chunks.length < maxChunks; i++) {
      const row = lines[i];
      if (bodyLines.length > 0 && currentLen + row.length + 1 > maxChunkChars) {
        flushRows();
      }
      bodyLines.push(row);
      currentLen += row.length + 1;
    }
    flushRows();
    if (chunks.length > 0) return chunks;
  }

  return splitProseIntoChunks(cleaned, maxChunkChars, maxChunks);
}

/**
 * Stratified coverage sampler: returns first, evenly spaced middle, and last chunks
 * so overview/summary prompts capture the entire document instead of only the top.
 */
export function sampleRepresentativeChunks(chunks: RagChunk[], count = 5): RankedRagChunk[] {
  if (chunks.length === 0) return [];
  if (chunks.length <= count) {
    return chunks.map((chunk) => ({
      ...chunk,
      score: 72,
      matchedTerms: ['coverage'],
    }));
  }

  const indices = new Set<number>();
  for (let i = 0; i < count; i++) {
    const idx = Math.round((i * (chunks.length - 1)) / (count - 1));
    indices.add(idx);
  }
  return Array.from(indices)
    .sort((a, b) => a - b)
    .map((idx) => ({
      ...chunks[idx],
      score: 72,
      matchedTerms: ['coverage'],
    }));
}

/**
 * Hybrid BM25 + fuzzy typo-tolerant + synonym + exact-phrase + entity-hint scorer.
 */
export function retrieveChunksForQuery(
  chunks: RagChunk[],
  query: string,
  topK = 5
): RagRetrievalResult {
  if (chunks.length === 0) return { chunks: [], mode: 'none', signals: [] };

  const queryRawTerms = tokenizeRaw(query).filter((w) => !STOP_WORDS.has(w));
  const queryTerms = Array.from(new Set(queryRawTerms.map(stemWord)));
  const docTokens = chunks.map((c) => tokenize(c.text));
  const docTokenSets = docTokens.map((t) => new Set(t));
  const docCount = chunks.length;
  const avgDocLen = docTokens.reduce((sum, t) => sum + t.length, 0) / Math.max(1, docCount);

  // Build BM25 document frequency across direct terms
  const df = new Map<string, number>();
  for (const term of queryTerms) {
    let count = 0;
    for (const set of docTokenSets) {
      if (set.has(term)) count += 1;
    }
    df.set(term, count);
  }

  // Prepare bigrams for phrase matching
  const rawLowerTerms = tokenizeRaw(query);
  const bigrams: string[] = [];
  for (let i = 0; i < rawLowerTerms.length - 1; i++) {
    bigrams.push(`${rawLowerTerms[i]} ${rawLowerTerms[i + 1]}`);
  }
  const queryLower = query.trim().toLowerCase();
  const activeHints = ENTITY_HINTS.filter((h) => h.queryRe.test(query));

  const k1 = 1.5;
  const b = 0.75;
  const usedSignals = new Set<string>();
  const scored: Array<RankedRagChunk & { rawScore: number }> = [];

  for (let idx = 0; idx < chunks.length; idx++) {
    const chunk = chunks[idx];
    const tokens = docTokens[idx];
    const tokenSet = docTokenSets[idx];
    const textLower = chunk.text.toLowerCase();
    const docLen = Math.max(1, tokens.length);

    const tfMap = new Map<string, number>();
    for (const t of tokens) tfMap.set(t, (tfMap.get(t) ?? 0) + 1);

    let bm25 = 0;
    let fuzzyBonus = 0;
    let synonymBonus = 0;
    let entityBonus = 0;
    let phraseBonus = 0;
    const matchedTerms: string[] = [];

    for (const term of queryTerms) {
      const tf = tfMap.get(term) ?? 0;
      if (tf > 0) {
        const nq = df.get(term) ?? 0;
        const idf = Math.log((docCount - nq + 0.5) / (nq + 0.5) + 1);
        const norm = tf + k1 * (1 - b + (b * docLen) / Math.max(1, avgDocLen));
        bm25 += idf * ((tf * (k1 + 1)) / norm);
        matchedTerms.push(term);
        usedSignals.add('bm25');
        continue;
      }

      // Check synonym expansion (including structural invoice headers like "From:" / "To:")
      const syns = SYNONYM_MAP.get(term) ?? [];
      const hitSyn = syns.find(
        (s) =>
          tokenSet.has(s) ||
          (s === 'from' && /\bfrom\s*:/i.test(chunk.text)) ||
          (s === 'to' && /\b(?:to|bill\s+to)\s*:/i.test(chunk.text))
      );
      if (hitSyn) {
        synonymBonus += 0.9;
        matchedTerms.push(`~${hitSyn}`);
        usedSignals.add('synonym');
        continue;
      }

      // Bounded typo-tolerant fuzzy match for words >= 5 chars
      if (term.length >= 5) {
        const maxDist = term.length >= 8 ? 2 : 1;
        const fuzzyHit = Array.from(tokenSet).find(
          (tok) => tok.length >= 4 && editDistanceWithin(term, tok, maxDist)
        );
        if (fuzzyHit) {
          fuzzyBonus += 0.75;
          matchedTerms.push(`≈${fuzzyHit}`);
          usedSignals.add('fuzzy');
        }
      }
    }

    // Exact substring & bigram phrase boosts
    if (queryLower.length >= 4 && textLower.includes(queryLower)) {
      phraseBonus += 2.2;
      usedSignals.add('phrase');
    } else {
      for (const bg of bigrams) {
        if (bg.length >= 6 && textLower.includes(bg)) {
          phraseBonus += 0.9;
          usedSignals.add('phrase');
        }
      }
    }

    // Entity/pattern hint boosts fused directly into the same ranking
    for (const hint of activeHints) {
      if (hint.contentRe.test(chunk.text)) {
        entityBonus += 1.45;
        matchedTerms.push(`#${hint.tag}`);
        usedSignals.add('entity');
      }
    }

    const headingBoost =
      chunk.heading && queryTerms.some((t) => chunk.heading!.toLowerCase().includes(t)) ? 0.55 : 0;

    const total = bm25 + synonymBonus + fuzzyBonus + phraseBonus + entityBonus + headingBoost;
    if (total > 0) {
      scored.push({
        ...chunk,
        rawScore: total,
        score: Math.min(99, Math.round(total * 24)),
        matchedTerms: Array.from(new Set(matchedTerms)).slice(0, 6),
      });
    }
  }

  if (scored.length > 0) {
    scored.sort((a, b) => b.rawScore - a.rawScore);
    const maxRaw = scored[0].rawScore;
    const normalized = scored.slice(0, topK).map((item) => ({
      id: item.id,
      label: item.label,
      text: item.text,
      heading: item.heading,
      matchedTerms: item.matchedTerms,
      // Combine relative rank against best hit with absolute confidence cap
      score: Math.min(
        99,
        Math.max(
          28,
          Math.round(
            (item.rawScore / Math.max(0.5, maxRaw)) * Math.min(98, 52 + item.rawScore * 14)
          )
        )
      ),
    }));

    const signals = Array.from(usedSignals);
    const mode: RagRetrievalMode =
      signals.length > 1
        ? 'hybrid'
        : signals[0] === 'entity'
          ? 'entity'
          : signals[0] === 'fuzzy'
            ? 'fuzzy'
            : 'lexical';
    const truncatedNote =
      chunks.length >= 80
        ? 'Note: Document reached the 80-chunk cap; later sections may be omitted.'
        : undefined;
    return {
      chunks: normalized,
      mode,
      signals,
      ...(truncatedNote ? { structuredNote: truncatedNote } : {}),
    };
  }

  // Overview / count / broad questions sample across intro, middle, and end
  if (SUMMARY_INTENT_RE.test(query) || COUNT_INTENT_RE.test(query)) {
    const capNote = chunks.length >= 80 ? ' (80-chunk cap reached)' : '';
    return {
      chunks: sampleRepresentativeChunks(chunks, topK),
      mode: 'overview',
      signals: ['coverage'],
      structuredNote: `Sampled evenly across ${chunks.length} section${chunks.length === 1 ? '' : 's'}${capNote}`,
    };
  }

  return { chunks: [], mode: 'none', signals: [] };
}

/**
 * Backwards-compatible wrapper for callers expecting RankedRagChunk[].
 */
export function retrieveTopChunks(chunks: RagChunk[], query: string, topK = 4): RankedRagChunk[] {
  return retrieveChunksForQuery(chunks, query, topK).chunks;
}

/**
 * Lightweight zero-token contextual reranker: boosts chunks whose heading or
 * dense term coverage aligns closely with the query without ever promoting
 * zero-score chunks.
 */
export function rerankChunks(chunks: RankedRagChunk[], query: string): RankedRagChunk[] {
  if (chunks.length <= 1) return chunks;
  const qTerms = Array.from(new Set(tokenize(query)));
  if (qTerms.length === 0) return chunks;

  return chunks
    .map((c) => {
      const headingLower = (c.heading ?? '').toLowerCase();
      const textLower = c.text.toLowerCase();
      const headingHits = qTerms.filter((t) => headingLower.includes(t)).length;
      const coverage = qTerms.filter((t) => textLower.includes(t)).length / qTerms.length;
      const adjusted = Math.min(99, Math.round(c.score + headingHits * 5 + coverage * 10));
      return { ...c, score: adjusted };
    })
    .sort((a, b) => b.score - a.score);
}
