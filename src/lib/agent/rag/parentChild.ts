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
 */
export function buildParentChildChunks(
  baseChunks: RagChunk[],
  maxParentChars = 1050
): HierarchicalChunk[] {
  if (baseChunks.length === 0) return [];

  return baseChunks.map((chunk, idx) => {
    const parts: string[] = [];
    const prev = baseChunks[idx - 1];
    const next = baseChunks[idx + 1];

    // Only merge neighbors from the same document heading to keep citations accurate
    const sameDoc = (other: RagChunk | undefined) => {
      if (!other) return false;
      const a = (chunk.heading ?? '').split(' · ')[0];
      const b = (other.heading ?? '').split(' · ')[0];
      return Boolean(a && a === b);
    };

    if (prev && sameDoc(prev) && chunk.text.length + prev.text.length <= maxParentChars) {
      parts.push(prev.text.slice(-260));
    }
    parts.push(chunk.text);
    const currentLen = parts.join('\n\n').length;
    if (next && sameDoc(next) && currentLen + next.text.length <= maxParentChars) {
      parts.push(next.text.slice(0, 260));
    }

    const parentText = parts.join('\n\n').slice(0, 1180);
    return {
      ...chunk,
      parentId: chunk.id,
      parentText,
    };
  });
}
