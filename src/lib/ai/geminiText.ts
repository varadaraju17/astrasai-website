/**
 * Extracts only visible (non-thought) text parts from a Gemini generateContent
 * or streamGenerateContent JSON response payload.
 */
export function extractGeminiText(data: unknown): string {
  if (!data || typeof data !== 'object') return '';
  const candidates = (data as { candidates?: unknown }).candidates;
  if (!Array.isArray(candidates) || candidates.length === 0) return '';
  const first = candidates[0] as { content?: { parts?: unknown } } | undefined;
  const parts = first?.content?.parts;
  if (!Array.isArray(parts)) return '';
  return parts
    .filter(
      (part): part is { text: string; thought?: boolean } =>
        Boolean(part) &&
        typeof part === 'object' &&
        !(part as { thought?: unknown }).thought &&
        typeof (part as { text?: unknown }).text === 'string'
    )
    .map((part) => part.text)
    .join('');
}
