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
  indexedCount: number;
  totalCount: number;
  isPartial: boolean;
  retryAfterSec?: number;
  error?: string;
}

const MAX_TRANSIENT_RETRY_WAIT_MS = 2500;

function parseRetryAfterMs(headerVal: string | null): number | null {
  if (!headerVal) return null;
  const seconds = Number(headerVal);
  if (Number.isFinite(seconds) && seconds > 0) {
    return Math.round(seconds * 1000);
  }
  return null;
}

function waitMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Ensures all provided chunks have cached `gemini-embedding-001` (768-dim, L2-normalized)
 * vectors in IndexedDB, calling `/api/tools/rag-embed` ONLY for uncached chunks in batches of 24.
 * Retries a transient 429/503 batch at most once (when Retry-After <= 3s) and surfaces
 * explicit partial-index metadata when rate-limited or interrupted.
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

  const totalCount = chunks.length;
  if (missing.length === 0) {
    return { vectorsById, indexedCount: vectorsById.size, totalCount, isPartial: false };
  }

  for (let i = 0; i < missing.length; i += 24) {
    const batch = missing.slice(i, i + 24);
    let succeeded = false;
    let lastError =
      'Could not enable semantic search right now. Using instant local search instead.';
    let lastRetryAfterSec: number | undefined;

    for (let attempt = 0; attempt < 2; attempt++) {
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
        const retryMs = parseRetryAfterMs(res.headers.get('Retry-After'));
        if (retryMs !== null) {
          lastRetryAfterSec = Math.ceil(retryMs / 1000);
        }

        const data = (await res.json().catch(() => null)) as {
          vectors?: number[][];
          error?: string;
        } | null;

        if (!res.ok || !data?.vectors || data.vectors.length !== batch.length) {
          lastError = data?.error || lastError;
          const isTransient = res.status === 429 || res.status === 503;
          const canRetry =
            attempt === 0 &&
            isTransient &&
            (retryMs === null || retryMs <= MAX_TRANSIENT_RETRY_WAIT_MS + 500);
          if (canRetry) {
            await waitMs(Math.min(retryMs ?? 800, MAX_TRANSIENT_RETRY_WAIT_MS));
            continue;
          }
          break;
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
        succeeded = true;
        break;
      } catch {
        lastError = 'Network error while indexing semantic vectors.';
        if (attempt === 0) {
          await waitMs(600);
          continue;
        }
      }
    }

    if (!succeeded) {
      const indexedCount = vectorsById.size;
      const isPartial = indexedCount > 0 && indexedCount < totalCount;
      const partialNote = isPartial
        ? `Indexed ${indexedCount}/${totalCount} chunks (partial). ${lastError}`
        : lastError;
      return {
        vectorsById,
        indexedCount,
        totalCount,
        isPartial,
        retryAfterSec: lastRetryAfterSec,
        error: partialNote,
      };
    }
  }

  return {
    vectorsById,
    indexedCount: vectorsById.size,
    totalCount,
    isPartial: vectorsById.size < totalCount,
  };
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
