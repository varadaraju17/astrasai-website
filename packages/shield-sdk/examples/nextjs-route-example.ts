/**
 * Example Next.js App Router handler wrapping an outbound LLM call with Astras AI Shield.
 */
import { createShield } from '../src/index';

const shield = createShield({ profile: 'india-strict' });

export async function POST(req: Request): Promise<Response> {
  const { prompt } = (await req.json()) as { prompt?: string };
  if (!prompt || typeof prompt !== 'string') {
    return Response.json({ error: 'Prompt required' }, { status: 400 });
  }

  const protectedPrompt = shield.redact({
    text: prompt,
    blockHighRiskSecrets: true,
    mode: 'typed',
  });

  if (protectedPrompt.status === 'blocked' || protectedPrompt.protectedText === null) {
    return Response.json(
      {
        error: 'Prompt blocked due to high-risk secret/credential.',
        categories: protectedPrompt.categories,
      },
      { status: 422 }
    );
  }

  // Forward ONLY protectedPrompt.protectedText to your authorized provider.
  return Response.json({
    safeToSend: true,
    protectedText: protectedPrompt.protectedText,
    categories: protectedPrompt.categories,
  });
}
