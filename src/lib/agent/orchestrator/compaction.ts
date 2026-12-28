const DEFAULT_MAX_SECTION_CHARS = 1_500;
const DEFAULT_MAX_TOTAL_CHARS = 4_500;

export function estimateTokenCount(text: string): number {
  return Math.ceil(text.length / 4);
}

/**
 * Deterministic fair-share head+tail context compaction keeping intermediate tool
 * outputs bounded inside Groq's 8K TPM free-tier cap while preserving leading and
 * trailing facts across every non-empty section.
 */
export function compactEvidenceSections(
  sections: ReadonlyArray<{ label: string; content: string }>,
  options?: { maxSectionChars?: number; maxTotalChars?: number }
): { compacted: string; estimatedTokens: number; truncated: boolean } {
  const maxSection = options?.maxSectionChars ?? DEFAULT_MAX_SECTION_CHARS;
  const maxTotal = options?.maxTotalChars ?? DEFAULT_MAX_TOTAL_CHARS;
  const cleaned = sections
    .map((sec) => ({ label: sec.label, text: sec.content.replace(/\s+/g, ' ').trim() }))
    .filter((sec) => sec.text.length > 0);

  if (cleaned.length === 0) {
    return { compacted: '', estimatedTokens: 0, truncated: false };
  }

  let truncated = false;
  const parts: string[] = [];
  const labelOverhead = cleaned.reduce((sum, s) => sum + s.label.length + 5, 0);
  const usableBudget = Math.max(0, maxTotal - labelOverhead);
  const fairShare = Math.max(64, Math.floor(usableBudget / cleaned.length));
  const marker = ' ...[omitted]... ';

  for (const sec of cleaned) {
    const cap = Math.min(maxSection, fairShare);
    let body: string;
    if (sec.text.length <= cap) {
      body = sec.text;
    } else {
      truncated = true;
      const keep = Math.max(16, cap - marker.length);
      const headLen = Math.ceil(keep * 0.65);
      const tailLen = Math.max(0, keep - headLen);
      body =
        tailLen > 0
          ? `${sec.text.slice(0, headLen)}${marker}${sec.text.slice(-tailLen)}`
          : `${sec.text.slice(0, Math.max(0, cap - 16))}...[truncated]`;
    }
    parts.push(`[${sec.label}]\n${body}`);
  }

  const compacted = parts.join('\n\n');
  return { compacted, estimatedTokens: estimateTokenCount(compacted), truncated };
}
