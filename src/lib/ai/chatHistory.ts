import type { ChatMessage } from '@/types';

export const MAX_CHAT_MESSAGES = 12;
export const MAX_CHAT_MESSAGE_CHARS = 1500;
export const MAX_CHAT_TOTAL_CHARS = 12000;
export const MAX_CHAT_BODY_BYTES = 32 * 1024;

/**
 * Slices a string cleanly by Unicode code points so emoji surrogate pairs
 * are never split mid-character, while also respecting UTF-16 max length.
 */
export function safeSliceText(value: string, maxChars: number): string {
  if (maxChars <= 0) return '';
  if (value.length <= maxChars) return value;
  const codePoints = Array.from(value);
  let out = '';
  for (const cp of codePoints) {
    if (out.length + cp.length > maxChars) break;
    out += cp;
  }
  return out;
}

function sanitizeAssistantTurn(text: string): string {
  // Neutralize boundary markers or forged system tags inside client-supplied assistant turns.
  return text
    .replace(/<<<|>>>/g, '')
    .replace(/<\/?(?:system|developer|instruction)\s*>/gi, '')
    .trim();
}

export function trimHistory(
  history: ChatMessage[],
  maxTurns = MAX_CHAT_MESSAGES,
  maxTotalChars = MAX_CHAT_TOTAL_CHARS
): ChatMessage[] {
  const normalized: ChatMessage[] = [];
  for (const msg of history) {
    const rawText =
      msg.role === 'assistant' ? sanitizeAssistantTurn(msg.content) : msg.content.trim();
    if (!rawText) continue;

    // Coalesce consecutive same-role turns so providers receive alternating roles.
    const prev = normalized.at(-1);
    if (prev && prev.role === msg.role) {
      prev.content = `${prev.content}\n\n${rawText}`;
    } else {
      normalized.push({ role: msg.role, content: rawText });
    }
  }

  const kept: ChatMessage[] = [];
  const encoder = new TextEncoder();
  let remainingChars = maxTotalChars;
  // Reserve space for both the stream flag and the messages envelope.
  let remainingBytes = MAX_CHAT_BODY_BYTES - 64;

  for (let i = normalized.length - 1; i >= 0 && kept.length < maxTurns; i--) {
    const { role, content } = normalized[i];
    const text = safeSliceText(content, Math.min(MAX_CHAT_MESSAGE_CHARS, remainingChars)).trim();
    if (!text) continue;

    const bytes = encoder.encode(JSON.stringify({ role, content: text })).length + 1;
    if (bytes > remainingBytes) break;
    kept.unshift({ role, content: text });
    remainingChars -= text.length;
    remainingBytes -= bytes;
    if (remainingChars === 0) break;
  }

  // A retained assistant turn needs its preceding user turn.
  while (kept[0]?.role === 'assistant') kept.shift();
  return kept;
}
