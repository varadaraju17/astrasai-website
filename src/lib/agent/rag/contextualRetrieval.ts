import type { RagChunk } from '@/lib/agent/skills/ragEngine';

export interface ContextualRagChunk extends RagChunk {
  /** Hierarchical breadcrumb extracted from heading/label metadata (e.g. `Doc > Section > Topic`). */
  contextPrefix: string;
  /** Enriched text used for indexing/search ONLY (preserves clean `text` for UI display). */
  contextualText: string;
}

const MARKDOWN_HEADING_RE = /^(#{1,4})\s+(.{1,100})$/;

function cleanSegment(raw: string): string {
  return raw
    .replace(/^#+\s*/, '')
    .replace(/[\r\n[\]\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
}

/**
 * Extracts a concise document/section breadcrumb string for a chunk without any LLM calls.
 * Preserves parent heading lineage across multi-section docs so short chunks
 * like "Churn fell to 2.1%" keep their subject & quarter context during retrieval.
 */
export function buildChunkContextPrefix(
  chunk: RagChunk,
  activeHeadings: readonly string[] = []
): string {
  const segments: string[] = [];
  const label = cleanSegment(chunk.label);
  if (label) segments.push(label);

  const headingParts = (chunk.heading ?? '')
    .split(/\s*(?:·|>|\/|—)\s*/)
    .map(cleanSegment)
    .filter(Boolean);

  for (const part of [...activeHeadings.map(cleanSegment), ...headingParts]) {
    if (!part) continue;
    const lower = part.toLowerCase();
    if (segments.some((s) => s.toLowerCase() === lower)) continue;
    segments.push(part);
    if (segments.length >= 4) break;
  }

  return segments.join(' > ');
}

/**
 * Enriches ordered chunks with deterministic Contextual Retrieval prefixes (`#53`, 0 LLM tokens).
 * Tracks live Markdown heading stack (`#`..`####`) per document label so chunks without an
 * explicit `heading` inherit their enclosing section title automatically.
 */
export function enrichChunksWithContext(chunks: readonly RagChunk[]): ContextualRagChunk[] {
  if (chunks.length === 0) return [];

  const headingStacksByLabel = new Map<string, string[]>();

  return chunks.map((chunk) => {
    const labelKey = cleanSegment(chunk.label).toLowerCase() || '__default__';
    const stack = headingStacksByLabel.get(labelKey) ?? [];

    // Update Markdown heading stack if this chunk introduces H1..H4 lines
    let localStack = [...stack];
    for (const line of chunk.text.split(/\r?\n/)) {
      const m = MARKDOWN_HEADING_RE.exec(line.trim());
      if (!m) continue;
      const level = m[1].length;
      const title = cleanSegment(m[2]);
      if (!title) continue;
      localStack = localStack.slice(0, level - 1);
      localStack[level - 1] = title;
    }
    headingStacksByLabel.set(labelKey, localStack);

    // Build prefix from the enclosing stack (prefer pre-existing stack when chunk only references it)
    const activeHeadings = (localStack.length > 0 ? localStack : stack).filter(Boolean);
    const contextPrefix = buildChunkContextPrefix(chunk, activeHeadings);
    const contextualText =
      contextPrefix && !chunk.text.toLowerCase().includes(contextPrefix.toLowerCase())
        ? `[Context: ${contextPrefix}]\n${chunk.text}`
        : chunk.text;

    return {
      ...chunk,
      contextPrefix,
      contextualText,
    };
  });
}

/**
 * Helper converting ContextualRagChunk[] into RagChunk[] with contextualized text
 * for BM25/hybrid retrieval while retaining a map back to clean display text.
 */
export function toSearchableChunks(contextual: readonly ContextualRagChunk[]): {
  searchChunks: RagChunk[];
  displayById: Map<number, ContextualRagChunk>;
} {
  const displayById = new Map<number, ContextualRagChunk>();
  const searchChunks: RagChunk[] = contextual.map((c) => {
    displayById.set(c.id, c);
    return {
      id: c.id,
      label: c.label,
      heading: c.contextPrefix || c.heading,
      text: c.contextualText,
    };
  });
  return { searchChunks, displayById };
}
