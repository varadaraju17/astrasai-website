import { PRICING_SECTIONS, formatCurrencyAmount } from '@/data/pricingData';
import { BRAND } from '@/data/siteData';

const GREETING_RE = /\b(hi|hello|hey|namaste)\b/i;
const PRICING_RE = /\b(price|pricing|cost|how much|quote|budget|fee|rate|plans?)\b/i;

function getPlanPrice(
  categorySubstr: string,
  planName: string
): { inr: string; usd: string } | null {
  const section = PRICING_SECTIONS.find((s) =>
    s.category.toLowerCase().includes(categorySubstr.toLowerCase())
  );
  const plan = section?.plans.find((p) => p.name.toLowerCase() === planName.toLowerCase());
  if (!plan) return null;
  const suffix = plan.suffix ?? '';
  return {
    inr: `${formatCurrencyAmount(plan.priceInr, 'INR')}${suffix}`,
    usd: `~${formatCurrencyAmount(plan.priceInr, 'USD')}${suffix} USD`,
  };
}

export async function* readSseData(body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  try {
    while (true) {
      const { done, value } = await reader.read();
      buffer += done ? decoder.decode() + '\n' : decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      if (buffer.length > 64 * 1024) throw new Error('Oversized SSE line');

      for (const line of lines) {
        const trimmed = line.trim();
        if (trimmed.startsWith('data:')) {
          const payload = trimmed.slice(5).trim();
          if (payload) yield payload;
        }
      }
      if (done) break;
    }
  } finally {
    void reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

export function fallbackAnswer(q: string): string {
  const text = q.trim();
  const starter = getPlanPrice('Website', 'Starter');
  const business = getPlanPrice('Website', 'Business');
  const enterprise = getPlanPrice('Website', 'Enterprise');
  const basicApp = getPlanPrice('Mobile', 'Basic App');

  if (GREETING_RE.test(text)) {
    const startNote = starter ? ` (from ${starter.inr})` : '';
    return `Hello! I'm Astra from ${BRAND.name}. Ask me about AI websites${startNote}, mobile apps, custom AI agents, or career mentorship.`;
  }
  if (PRICING_RE.test(text)) {
    const parts: string[] = [];
    if (starter) parts.push(`Starter AI websites start at ${starter.inr} (${starter.usd})`);
    if (business) parts.push(`Business AI websites are ${business.inr} (${business.usd})`);
    if (enterprise) parts.push(`Enterprise platforms start at ${enterprise.inr}`);
    if (basicApp) parts.push(`mobile apps start at ${basicApp.inr}`);
    const summary = parts.length > 0 ? `${parts.join(', ')}. ` : '';
    return `${summary}Standard payment is 50% advance, 50% on delivery. Visit https://astrasai.in/pricing or reach us at ${BRAND.email}.`;
  }
  return `I'm Astra from ${BRAND.name}! We build AI websites, mobile apps, custom AI agents, digital marketing, and academic project support. Reach us at ${BRAND.email} or WhatsApp ${BRAND.phone}.`;
}
