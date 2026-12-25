export interface RagChunk {
  id: number;
  label: string;
  text: string;
}

export interface RankedRagChunk extends RagChunk {
  score: number;
  matchedTerms: string[];
}

const STOP_WORDS = new Set([
  'the', 'is', 'at', 'which', 'on', 'a', 'an', 'and', 'or', 'of', 'to', 'in', 'for', 'with',
  'by', 'as', 'from', 'that', 'this', 'it', 'are', 'be', 'was', 'were', 'have', 'has', 'had',
  'do', 'does', 'did', 'can', 'could', 'will', 'would', 'should', 'what', 'when', 'where',
  'who', 'how', 'why', 'your', 'my', 'our', 'their', 'about', 'into', 'than', 'then', 'there',
]);

function tokenize(input: string): string[] {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
}

/**
 * Splits pasted FAQs, Markdown, or policy documents into bounded overlapping
 * passages entirely inside the browser (zero embedding API cost, zero uploads).
 */
export function chunkKnowledgeText(rawText: string, maxChunkChars = 520): RagChunk[] {
  const cleaned = rawText.replace(/\r\n/g, '\n').trim();
  if (!cleaned) return [];

  const blocks = cleaned
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean);

  const chunks: RagChunk[] = [];
  let buffer = '';

  const flush = () => {
    const trimmed = buffer.trim();
    if (!trimmed) return;
    const id = chunks.length + 1;
    chunks.push({ id, label: `Source #${id}`, text: trimmed });
    buffer = '';
  };

  for (const block of blocks) {
    if (block.length > maxChunkChars) {
      flush();
      for (let i = 0; i < block.length; i += maxChunkChars - 60) {
        const slice = block.slice(i, i + maxChunkChars).trim();
        if (slice) {
          const id = chunks.length + 1;
          chunks.push({ id, label: `Source #${id}`, text: slice });
        }
        if (chunks.length >= 80) return chunks;
      }
      continue;
    }

    if (buffer && buffer.length + block.length + 2 > maxChunkChars) {
      flush();
    }
    buffer = buffer ? `${buffer}\n\n${block}` : block;
    if (chunks.length >= 80) return chunks;
  }

  flush();
  return chunks.slice(0, 80);
}

/**
 * Ranks chunks against the user query using TF-IDF weighted lexical overlap
 * with phrase bonus — transparent, deterministic, and instant on-device.
 */
export function retrieveTopChunks(
  chunks: RagChunk[],
  query: string,
  topK = 4
): RankedRagChunk[] {
  if (chunks.length === 0) return [];
  const queryTerms = Array.from(new Set(tokenize(query)));
  if (queryTerms.length === 0) return [];

  const docTokens = chunks.map((c) => tokenize(c.text));
  const df = new Map<string, number>();
  for (const term of queryTerms) {
    let count = 0;
    for (const tokens of docTokens) {
      if (tokens.includes(term)) count += 1;
    }
    df.set(term, count);
  }

  const totalDocs = chunks.length;
  const queryLower = query.trim().toLowerCase();

  const scored: RankedRagChunk[] = chunks.map((chunk, idx) => {
    const tokens = docTokens[idx];
    const tokenCounts = new Map<string, number>();
    for (const t of tokens) tokenCounts.set(t, (tokenCounts.get(t) ?? 0) + 1);

    let score = 0;
    const matchedTerms: string[] = [];

    for (const term of queryTerms) {
      const tf = tokenCounts.get(term) ?? 0;
      if (tf === 0) continue;
      matchedTerms.push(term);
      const idf = Math.log((totalDocs + 1) / ((df.get(term) ?? 0) + 1)) + 1;
      score += (1 + Math.log(tf)) * idf;
    }

    // Small boost when exact substring phrase appears
    if (queryLower.length >= 4 && chunk.text.toLowerCase().includes(queryLower)) {
      score += 2.5;
    }

    // Normalize slightly for readability (0..100 confidence indicator)
    const normalized = matchedTerms.length > 0 ? Math.min(99, Math.round(score * 16)) : 0;
    return { ...chunk, score: normalized, matchedTerms };
  });

  return scored
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);
}
