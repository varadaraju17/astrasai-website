export interface RankedItemRef {
  id: number;
  score: number;
}

export interface RrfFusedItem {
  id: number;
  rrfScore: number;
  normalizedScore: number;
  sources: string[];
}

/**
 * L2-normalizes a vector in place-safe copy. Required for `gemini-embedding-001`
 * when `outputDimensionality` is below 3072 (Matryoshka truncation).
 */
export function l2Normalize(vec: number[]): number[] {
  let sumSq = 0;
  for (let i = 0; i < vec.length; i++) {
    sumSq += vec[i] * vec[i];
  }
  const mag = Math.sqrt(sumSq);
  if (!Number.isFinite(mag) || mag === 0) return vec.slice();
  return vec.map((v) => v / mag);
}

/**
 * Cosine similarity between two equal-length vectors. Returns 0 on mismatch.
 */
export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  if (!Number.isFinite(denom) || denom === 0) return 0;
  return dot / denom;
}

/**
 * Reciprocal Rank Fusion (RRF): combines multiple ranked lists (e.g. BM25 lexical
 * and dense vector search) using `score = sum(weight / (k + rank))`.
 * Documents appearing near the top of BOTH lists consistently outrank single-signal hits.
 */
export function fuseRankingsRrf(
  lists: Array<{ name: string; weight?: number; items: RankedItemRef[] }>,
  k = 60,
  topK = 5
): RrfFusedItem[] {
  const map = new Map<number, { rrfScore: number; sources: Set<string> }>();

  for (const list of lists) {
    const weight = list.weight ?? 1;
    list.items.forEach((item, idx) => {
      const rank = idx + 1;
      const contrib = weight / (k + rank);
      const entry = map.get(item.id) ?? { rrfScore: 0, sources: new Set<string>() };
      entry.rrfScore += contrib;
      entry.sources.add(list.name);
      map.set(item.id, entry);
    });
  }

  const results = Array.from(map.entries())
    .map(([id, entry]) => ({
      id,
      rrfScore: entry.rrfScore,
      sources: Array.from(entry.sources),
    }))
    .sort((a, b) => b.rrfScore - a.rrfScore);

  const activeLists = lists.filter((l) => l.items.length > 0);
  const theoreticalMax = activeLists.reduce((sum, l) => sum + (l.weight ?? 1) / (k + 1), 0) || 1;
  const maxObserved = results[0]?.rrfScore || 1;
  const scaleDenom =
    activeLists.length > 1 ? theoreticalMax : Math.max(theoreticalMax, maxObserved);

  return results.slice(0, topK).map((r) => {
    const rawPct = Math.round((r.rrfScore / scaleDenom) * 96);
    const normalizedScore = Math.min(99, Math.max(20, rawPct));
    return {
      ...r,
      normalizedScore,
    };
  });
}
