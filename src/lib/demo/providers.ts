import type { TokenUsage } from '@/types';
import { SYSTEM_PROMPT, extractHtmlDocument } from '@/lib/demo/prompt';

export const GEMINI_FREE_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'] as const;

export interface ProviderResult {
  html: string | null;
  usage?: TokenUsage;
}

export async function callGemini(
  apiKey: string,
  model: string,
  userPrompt: string,
  signal: AbortSignal
): Promise<ProviderResult> {
  try {
    signal.throwIfAborted();
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
          contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
          generationConfig: { maxOutputTokens: 8192 },
        }),
        signal: AbortSignal.any([signal, AbortSignal.timeout(18_000)]),
      }
    );

    if (!res.ok) {
      void res.body?.cancel().catch(() => {});
      return { html: null };
    }
    const data = (await res.json().catch(() => null)) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      usageMetadata?: {
        promptTokenCount?: number;
        candidatesTokenCount?: number;
        totalTokenCount?: number;
      };
    } | null;

    const text =
      data?.candidates?.[0]?.content?.parts
        ?.map((part) => (typeof part.text === 'string' ? part.text : ''))
        .join('') ?? '';

    const meta = data?.usageMetadata;
    const usage: TokenUsage | undefined =
      meta && typeof meta.totalTokenCount === 'number'
        ? {
            promptTokens: Number(meta.promptTokenCount || 0),
            completionTokens: Number(meta.candidatesTokenCount || 0),
            totalTokens: Number(meta.totalTokenCount || 0),
          }
        : undefined;

    return { html: extractHtmlDocument(text), usage };
  } catch {
    return { html: null };
  }
}

export async function callOpenRouter(
  apiKey: string,
  userPrompt: string,
  signal: AbortSignal
): Promise<ProviderResult> {
  try {
    signal.throwIfAborted();
    const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
        'HTTP-Referer': 'https://astrasai.in',
        'X-Title': 'Astras AI Live Demo Preview',
      },
      body: JSON.stringify({
        model: 'openrouter/free',
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: userPrompt },
        ],
        max_tokens: 8192,
      }),
      signal: AbortSignal.any([signal, AbortSignal.timeout(18_000)]),
    });

    if (!res.ok) {
      void res.body?.cancel().catch(() => {});
      return { html: null };
    }
    const data = (await res.json().catch(() => null)) as {
      choices?: Array<{ message?: { content?: string } }>;
      usage?: {
        prompt_tokens?: number;
        completion_tokens?: number;
        total_tokens?: number;
      };
    } | null;

    const meta = data?.usage;
    const usage: TokenUsage | undefined =
      meta && typeof meta.total_tokens === 'number'
        ? {
            promptTokens: Number(meta.prompt_tokens || 0),
            completionTokens: Number(meta.completion_tokens || 0),
            totalTokens: Number(meta.total_tokens || 0),
          }
        : undefined;

    return { html: extractHtmlDocument(data?.choices?.[0]?.message?.content ?? ''), usage };
  } catch {
    return { html: null };
  }
}
