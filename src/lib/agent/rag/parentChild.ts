import type { RagChunk } from '@/lib/agent/skills/ragEngine';

export interface HierarchicalChunk extends RagChunk {
  parentId: number;
  parentText: string;
}

/**
 * Builds parent-child hierarchical chunks:
 * - Child chunks (~280-620 chars) are small & crisp for accurate BM25/vector matching.
 * - Each child links to its wider surrounding parent passage (~1,050 chars max)
 *   so the LLM always reads complete context without losing neighboring lines.
 * - Supports both heading-based documents and headingless prose grouped by adjacent index.
 * - Deduplicates identical parent passages via shared `parentId`.
 */
export function buildParentChildChunks(
  baseChunks: RagChunk[],
  maxParentChars = 1050
): HierarchicalChunk[] {
  if (baseChunks.length === 0) return [];

  const getDocKey = (chunk: RagChunk): string => {
    const raw = (chunk.heading ?? '').split(' · ')[0]?.trim() ?? '';
    return raw;
  };

  const canMerge = (a: RagChunk, b: RagChunk | undefined): boolean => {
    if (!b) return false;
    const keyA = getDocKey(a);
    const keyB = getDocKey(b);
    if (keyA || keyB) return Boolean(keyA && keyA === keyB);
    // Headingless prose: group only adjacent chunks (id delta === 1)
    return Math.abs(a.id - b.id) <= 1;
  };

  const parentIdByText = new Map<string, number>();

  return baseChunks.map((chunk, idx) => {
    const parts: string[] = [];
    const prev = baseChunks[idx - 1];
    const next = baseChunks[idx + 1];

    if (prev && canMerge(chunk, prev) && chunk.text.length + prev.text.length <= maxParentChars) {
      parts.push(prev.text.slice(-260));
    }
    parts.push(chunk.text);
    const currentLen = parts.join('\n\n').length;
    if (next && canMerge(chunk, next) && currentLen + next.text.length <= maxParentChars) {
      parts.push(next.text.slice(0, 260));
    }

    const parentText = parts.join('\n\n').slice(0, 1180);
    const existingParentId = parentIdByText.get(parentText);
    const parentId = existingParentId ?? chunk.id;
    if (existingParentId === undefined) {
      parentIdByText.set(parentText, parentId);
    }

    return {
      ...chunk,
      parentId,
      parentText,
    };
  });
}
