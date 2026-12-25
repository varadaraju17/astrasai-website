import type { ChatMessage } from '@/types';

const QUOTE_INTENT_REGEX =
  /\b(pric(e|ing)|cost|quote|budget|estimate|usd|inr|₹|\$|book\s+(?:a\s+)?(?:call|demo|consultation|session)|schedule\s+(?:a\s+)?call|consult(ation)?|hire\s+(?:us|you|astras|a\s+team|developers?)|proposal|mvp|whatsapp|contact\s+(?:us|info|astras|team)|get\s+started|(?:start|build|quote|scope)\s+(?:a\s+|my\s+|this\s+)?project|(?:project|free)\s+scope|(?:project|delivery|estimated)\s+timeline)\b/i;

export function hasQuoteIntent(text: string): boolean {
  return QUOTE_INTENT_REGEX.test(text);
}

export function shouldShowBookingCta(messages: ChatMessage[], idx: number): boolean {
  const msg = messages[idx];
  if (!msg || msg.role !== 'assistant' || idx === 0 || !msg.content.trim()) return false;
  const prevUser = messages[idx - 1]?.role === 'user' ? messages[idx - 1].content : '';
  return hasQuoteIntent(prevUser) || hasQuoteIntent(msg.content);
}
