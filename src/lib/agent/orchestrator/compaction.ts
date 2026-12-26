const DEFAULT_MAX_SECTION_CHARS = 1_500;
const DEFAULT_MAX_TOTAL_CHARS = 4_500;

export function estimateTokenCount(text: string): number {
  return Math.ceil(text.length / 4);
}

/**
 * Deterministic context compaction keeping intermediate tool outputs bounded
 * so multi-step orchestrator calls stay safely inside Groq's 8K TPM free-tier cap.
 */
export function compactEvidenceSections(
  sections: ReadonlyArray<{ label: string; content: string }>,
  options?: { maxSectionChars?: number; maxTotalChars?: number }
): { compacted: string; estimatedTokens: number; truncated: boolean } {
  const maxSection = options?.maxSectionChars ?? DEFAULT_MAX_SECTION_CHARS;
  const maxTotal = options?.maxTotalChars ?? DEFAULT_MAX_TOTAL_CHARS;
  let truncated = false;
  const parts: string[] = [];
  let usedChars = 0;

  for (const sec of sections) {
    if (usedChars >= maxTotal) {
      truncated = true;
      break;
    }
    const clean = sec.content.replace(/\s+/g, ' ').trim();
    if (!clean) continue;
    const remaining = maxTotal - usedChars;
    const cap = Math.min(maxSection, remaining);
    const body =
      clean.length > cap ? `${clean.slice(0, Math.max(0, cap - 16))}...[truncated]` : clean;
    if (clean.length > cap) truncated = true;
    const block = `[${sec.label}]\n${body}`;
    parts.push(block);
    usedChars += block.length + 2;
  }

  const compacted = parts.join('\n\n');
  return { compacted, estimatedTokens: estimateTokenCount(compacted), truncated };
}
