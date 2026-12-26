import { cosineSimilarity } from '@/lib/agent/rag/rrf';
import {
  EMBEDDING_DIM,
  EMBEDDING_MODEL_ID,
  hashChunkContent,
  loadCachedVectors,
  saveCachedVectors,
} from '@/lib/agent/rag/vectorStore';
import type { RagChunk } from '@/lib/agent/skills/ragEngine';

export interface IndexedVectorResult {
  vectorsById: Map<number, number[]>;
  error?: string;
}

/**
 * Ensures all provided chunks have cached `gemini-embedding-001` (768-dim, L2-normalized)
 * vectors in IndexedDB, calling `/api/tools/rag-embed` ONLY for uncached chunks in batches of 24.
 */
export async function ensureChunkVectors(chunks: RagChunk[]): Promise<IndexedVectorResult> {
  const keys = chunks.map((c) => hashChunkContent(c.text));
  const cached = await loadCachedVectors(keys);
  const vectorsById = new Map<number, number[]>();
  const missing: Array<{ chunk: RagChunk; key: string }> = [];

  chunks.forEach((chunk, idx) => {
    const key = keys[idx];
    const hit = cached.get(key);
    if (hit) vectorsById.set(chunk.id, hit);
    else missing.push({ chunk, key });
  });

  if (missing.length === 0) return { vectorsById };

  for (let i = 0; i < missing.length; i += 24) {
    const batch = missing.slice(i, i + 24);
    try {
      const res = await fetch('/api/tools/rag-embed', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          texts: batch.map((b) => b.chunk.text.slice(0, 1200)),
          taskType: 'RETRIEVAL_DOCUMENT',
          consent: true,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        vectors?: number[][];
        error?: string;
      } | null;
      if (!res.ok || !data?.vectors || data.vectors.length !== batch.length) {
        return {
          vectorsById,
          error:
            data?.error ||
            'Could not enable semantic search right now. Using instant local search instead.',
        };
      }
      const toSave = batch.map((item, idx) => {
        const vector = data.vectors![idx];
        vectorsById.set(item.chunk.id, vector);
        return {
          cacheKey: item.key,
          model: EMBEDDING_MODEL_ID,
          dim: EMBEDDING_DIM,
          vector,
          updatedAt: Date.now(),
        };
      });
      await saveCachedVectors(toSave);
    } catch {
      return { vectorsById, error: 'Network error while indexing semantic vectors.' };
    }
  }

  return { vectorsById };
}

/**
 * Embeds a query and ranks chunks by cosine similarity against cached document vectors.
 */
export async function rankByVectorSimilarity(
  query: string,
  chunks: RagChunk[],
  vectorsById: Map<number, number[]>,
  topK = 8
): Promise<{ items: Array<{ id: number; score: number }>; error?: string }> {
  try {
    const res = await fetch('/api/tools/rag-embed', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        texts: [query.slice(0, 1200)],
        taskType: 'RETRIEVAL_QUERY',
        consent: true,
      }),
    });
    const data = (await res.json().catch(() => null)) as {
      vectors?: number[][];
      error?: string;
    } | null;
    const queryVec = data?.vectors?.[0];
    if (!res.ok || !queryVec) {
      return { items: [], error: data?.error || 'Semantic query embedding unavailable.' };
    }

    const ranked = chunks
      .map((c) => {
        const vec = vectorsById.get(c.id);
        return {
          id: c.id,
          score: vec ? cosineSimilarity(queryVec, vec) : 0,
        };
      })
      .filter((x) => x.score > 0.25)
      .sort((a, b) => b.score - a.score)
      .slice(0, topK);

    return { items: ranked };
  } catch {
    return { items: [], error: 'Network error during semantic search.' };
  }
}
