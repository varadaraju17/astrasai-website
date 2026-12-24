import type { ChatMessage } from '@/types';

const QUOTE_INTENT_REGEX =
  /\b(pric(e|ing)|cost|quote|budget|estimate|usd|inr|₹|\$|book|call|consult(ation)?|hire|project|proposal|timeline|mvp|whatsapp|contact|get started|scope)\b/i;

export function hasQuoteIntent(text: string): boolean {
  return QUOTE_INTENT_REGEX.test(text);
}

export function shouldShowBookingCta(messages: ChatMessage[], idx: number): boolean {
  const msg = messages[idx];
  if (!msg || msg.role !== 'assistant' || idx === 0 || !msg.content.trim()) return false;
  const prevUser = messages[idx - 1]?.role === 'user' ? messages[idx - 1].content : '';
  return hasQuoteIntent(prevUser) || hasQuoteIntent(msg.content);
}
