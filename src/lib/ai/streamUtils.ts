export function createSseStream(
  body: ReadableStream<Uint8Array>,
  extractDelta: (json: unknown) => string | undefined
): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  const reader = body.getReader();
  const decoder = new TextDecoder();

  return new ReadableStream<Uint8Array>({
    async start(controller) {
      let buffer = '';
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() ?? '';
          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed.startsWith('data:')) continue;
            const payload = trimmed.slice(5).trim();
            if (payload === '[DONE]') {
              controller.close();
              return;
            }
            try {
              const delta = extractDelta(JSON.parse(payload));
              if (delta) controller.enqueue(encoder.encode(delta));
            } catch {
              // Ignore partial SSE JSON frame
            }
          }
        }
        controller.close();
      } catch {
        controller.close();
      }
    },
  });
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
