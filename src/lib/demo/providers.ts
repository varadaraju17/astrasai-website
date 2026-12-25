import type { TokenUsage } from '@/types';
import {
  COMPLETION_USAGE_FIELDS,
  GEMINI_USAGE_FIELDS,
  isPreDispatchFailure,
  readProviderUsage,
} from '@/lib/ai/telemetry';
import { SYSTEM_PROMPT, extractHtmlDocument } from '@/lib/demo/prompt';

export const GEMINI_FREE_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'] as const;

export interface ProviderResult {
  html: string | null;
  usage?: TokenUsage;
  unconfirmed?: boolean;
  failure?: string;
}

export async function callGemini(
  apiKey: string,
  model: string,
  userPrompt: string,
  signal: AbortSignal,
  timeoutMs = 18_000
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
          generationConfig: { maxOutputTokens: 8192, temperature: 0.72 },
        }),
        signal: AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]),
      }
    );

    if (!res.ok) {
      void res.body?.cancel().catch(() => {});
      return {
        html: null,
        unconfirmed: res.status === 408 || res.status === 504,
        failure: `http_${res.status}`,
      };
    }
    const data = (await res.json()) as {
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

    const usage = readProviderUsage(data?.usageMetadata, GEMINI_USAGE_FIELDS);

    return { html: extractHtmlDocument(text), usage };
  } catch (error) {
    const safe = isPreDispatchFailure(error);
    return {
      html: null,
      unconfirmed: !safe,
      failure: safe ? 'pre_dispatch' : 'unconfirmed_response',
    };
  }
}

export async function callOpenRouter(
  apiKey: string,
  userPrompt: string,
  signal: AbortSignal,
  timeoutMs = 18_000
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
      signal: AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]),
    });

    if (!res.ok) {
      void res.body?.cancel().catch(() => {});
      return {
        html: null,
        unconfirmed: res.status === 408 || res.status === 504,
        failure: `http_${res.status}`,
      };
    }
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
      usage?: {
        prompt_tokens?: number;
        completion_tokens?: number;
        total_tokens?: number;
      };
    } | null;

    const usage = readProviderUsage(data?.usage, COMPLETION_USAGE_FIELDS);

    return { html: extractHtmlDocument(data?.choices?.[0]?.message?.content ?? ''), usage };
  } catch (error) {
    const safe = isPreDispatchFailure(error);
    return {
      html: null,
      unconfirmed: !safe,
      failure: safe ? 'pre_dispatch' : 'unconfirmed_response',
    };
  }
}
