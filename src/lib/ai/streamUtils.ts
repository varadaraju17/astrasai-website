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
  const lower = q.toLowerCase().trim();
  if (lower.includes('hi') || lower.includes('hello') || lower.includes('hey')) {
    return "Hello! I'm Astra from Astras AI. Ask me about AI websites (from ₹15,000), mobile apps, custom AI agents, or career mentorship.";
  }
  if (lower.includes('price') || lower.includes('cost') || lower.includes('how much')) {
    return 'Starter AI websites start at ₹15,000 (~$162 USD), Business AI websites are ₹45,000 (~$487 USD), and Enterprise platforms start at ₹1,20,000+. Startup MVPs start at ₹50,000. Standard payment is 50% advance, 50% on delivery.';
  }
  return "I'm Astra from Astras AI! We build AI websites, mobile apps, custom AI agents, digital marketing, and academic project support. Reach us at services@astrasai.in or WhatsApp +91 8197489255.";
}
