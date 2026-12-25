import type { ChatMessage } from '@/types';

export const MAX_CHAT_MESSAGES = 12;
export const MAX_CHAT_MESSAGE_CHARS = 1500;
export const MAX_CHAT_TOTAL_CHARS = 12000;
export const MAX_CHAT_BODY_BYTES = 32 * 1024;

export function trimHistory(
  history: ChatMessage[],
  maxTurns = MAX_CHAT_MESSAGES,
  maxTotalChars = MAX_CHAT_TOTAL_CHARS
): ChatMessage[] {
  const kept: ChatMessage[] = [];
  const encoder = new TextEncoder();
  let remainingChars = maxTotalChars;
  // Reserve space for both the stream flag and the messages envelope.
  let remainingBytes = MAX_CHAT_BODY_BYTES - 64;

  for (let i = history.length - 1; i >= 0 && kept.length < maxTurns; i--) {
    const { role, content } = history[i];
    const text = content.trim().slice(0, Math.min(MAX_CHAT_MESSAGE_CHARS, remainingChars));
    if (!text.trim()) continue;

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
