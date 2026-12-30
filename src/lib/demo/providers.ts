import type { TokenUsage } from '@/types';
import {
  COMPLETION_USAGE_FIELDS,
  GEMINI_USAGE_FIELDS,
  isRetryableProviderError,
  parseRetryAfterSeconds,
  readProviderUsage,
} from '@/lib/ai/telemetry';
import { SYSTEM_PROMPT, extractHtmlDocument } from '@/lib/demo/prompt';
import { isApprovedFreeModel } from '@/lib/security/providerBudget';
import { protectOutboundPrompt } from '@/lib/shield/egressGuard';

export const GEMINI_FREE_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'] as const;

export interface ProviderResult {
  html: string | null;
  usage?: TokenUsage;
  unconfirmed?: boolean;
  failure?: string;
  cooldownSeconds?: number;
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
    const policy = isApprovedFreeModel('gemini', model);
    if (!policy.allowed) {
      return { html: null, failure: policy.reason ?? 'paid_blocked' };
    }
    const guard = protectOutboundPrompt(userPrompt, {
      destinationId: 'gemini',
      blockHighRiskSecrets: false,
    });
    if (!guard.allowed) return { html: null, failure: guard.blockedReason ?? 'shield_blocked' };
    const safePrompt = guard.sanitizedText;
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
          contents: [{ role: 'user', parts: [{ text: safePrompt }] }],
          generationConfig: { maxOutputTokens: 8192, temperature: 0.72 },
        }),
        signal: AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]),
      }
    );

    if (!res.ok) {
      const status = res.status;
      const retryHeader = res.headers.get('retry-after');
      void res.body?.cancel().catch(() => {});
      const retryable = isRetryableProviderError(null, status, signal);
      return {
        html: null,
        unconfirmed: !retryable && (status === 408 || status === 504),
        failure: `http_${status}`,
        ...(status === 429 || status === 503 || status === 408 || status === 504
          ? { cooldownSeconds: parseRetryAfterSeconds(retryHeader, status === 429 ? 60 : 30) }
          : {}),
      };
    }
    const data = (await res.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string; thought?: boolean }> };
        finishReason?: string;
      }>;
      usageMetadata?: unknown;
    } | null;

    const text =
      data?.candidates?.[0]?.content?.parts
        ?.filter((part) => !part.thought && typeof part.text === 'string')
        .map((part) => part.text)
        .join('') ?? '';

    const usage = readProviderUsage(data?.usageMetadata, GEMINI_USAGE_FIELDS);
    const finishReason = data?.candidates?.[0]?.finishReason;
    if (finishReason === 'SAFETY' || finishReason === 'RECITATION') {
      return { html: null, usage, failure: `finish_${finishReason.toLowerCase()}` };
    }

    return { html: extractHtmlDocument(text), usage };
  } catch (error) {
    if (signal.aborted) {
      return { html: null, unconfirmed: true, failure: 'caller_aborted' };
    }
    const retryable = isRetryableProviderError(error, undefined, signal);
    const isTimeout =
      error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError');
    return {
      html: null,
      unconfirmed: !retryable,
      failure: isTimeout
        ? 'provider_timeout'
        : retryable
          ? 'retryable_error'
          : 'unconfirmed_response',
      ...(isTimeout ? { cooldownSeconds: 30 } : {}),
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
    const policy = isApprovedFreeModel('openrouter', 'openrouter/free');
    if (!policy.allowed) {
      return { html: null, failure: policy.reason ?? 'paid_blocked' };
    }
    const guard = protectOutboundPrompt(userPrompt, {
      destinationId: 'openrouter',
      blockHighRiskSecrets: false,
    });
    if (!guard.allowed) return { html: null, failure: guard.blockedReason ?? 'shield_blocked' };
    const safePrompt = guard.sanitizedText;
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
          { role: 'user', content: safePrompt },
        ],
        temperature: 0.72,
        max_tokens: 8192,
        provider: { data_collection: 'deny' },
      }),
      signal: AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]),
    });

    if (!res.ok) {
      const status = res.status;
      const retryHeader = res.headers.get('retry-after');
      void res.body?.cancel().catch(() => {});
      const retryable = isRetryableProviderError(null, status, signal);
      return {
        html: null,
        unconfirmed: !retryable && (status === 408 || status === 504),
        failure: `http_${status}`,
        ...(status === 429 || status === 503 || status === 408 || status === 504
          ? { cooldownSeconds: parseRetryAfterSeconds(retryHeader, status === 429 ? 60 : 30) }
          : {}),
      };
    }
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string }; finish_reason?: string | null }>;
      usage?: unknown;
    } | null;

    const usage = readProviderUsage(data?.usage, COMPLETION_USAGE_FIELDS);
    const finishReason = data?.choices?.[0]?.finish_reason;
    const html = extractHtmlDocument(data?.choices?.[0]?.message?.content ?? '');

    if (!html && finishReason === 'length') {
      return { html: null, usage, failure: 'truncated_length' };
    }
    if (!html && finishReason === 'content_filter') {
      return { html: null, usage, failure: 'content_filter' };
    }

    return { html, usage };
  } catch (error) {
    if (signal.aborted) {
      return { html: null, unconfirmed: true, failure: 'caller_aborted' };
    }
    const retryable = isRetryableProviderError(error, undefined, signal);
    const isTimeout =
      error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError');
    return {
      html: null,
      unconfirmed: !retryable,
      failure: isTimeout
        ? 'provider_timeout'
        : retryable
          ? 'retryable_error'
          : 'unconfirmed_response',
      ...(isTimeout ? { cooldownSeconds: 30 } : {}),
    };
  }
}
