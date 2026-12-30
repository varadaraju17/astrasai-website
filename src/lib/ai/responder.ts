import type { ChatMessage, TokenUsage } from '@/types';
import {
  redactSensitivePromptText,
  runPolicyGuard,
  wrapWithNonceBoundary,
} from '@/lib/agent/policyGuard';
import { protectOutboundPrompt } from '@/lib/shield/egressGuard';
import { extractGeminiText } from '@/lib/ai/geminiText';
import { trimHistory } from '@/lib/ai/chatHistory';
import { buildSystemPrompt, type AssistantMode } from '@/lib/ai/knowledgeBase';
import { fallbackAnswer, readSseData } from '@/lib/ai/streamUtils';
import {
  COMPLETION_USAGE_FIELDS,
  GEMINI_USAGE_FIELDS,
  isRetryableProviderError,
  logAiTelemetry,
  parseRetryAfterSeconds,
  readProviderUsage,
} from '@/lib/ai/telemetry';
import { TIERED_FREE_MODELS } from '@/lib/ai/tieredModels';
import {
  isApprovedFreeModel,
  isModelOnCooldown,
  recordProviderTokens,
  reserveProviderCall,
  tripModelCooldown,
} from '@/lib/security/providerBudget';

export { trimHistory } from '@/lib/ai/chatHistory';

type ChatProviderId = 'groq' | 'gemini' | 'openrouter';

interface ChatProvider {
  provider: ChatProviderId;
  model: string;
  apiKey: string;
  timeoutMs: number;
  maxOutputTokens: number;
  isHeavy: boolean;
}

interface ChatReply {
  text: string;
  provider: ChatProviderId | 'fallback';
  ok: boolean;
  usage?: TokenUsage;
}

type Completion = (result: ChatReply) => void;

interface ChatFrame {
  choices?: Array<{
    delta?: { content?: string };
    message?: { content?: string };
    finish_reason?: string | null;
  }>;
  candidates?: Array<{
    content?: { parts?: Array<{ text?: string; thought?: boolean }> };
    finishReason?: string;
  }>;
  error?: unknown;
  usage?: unknown;
  x_groq?: { usage?: unknown };
  usageMetadata?: unknown;
}

const DEFAULT_ATTEMPT_TIMEOUT_MS = 8_000;
const COOLDOWN_429_SECONDS = 60;
const COOLDOWN_503_SECONDS = 30;
const COOLDOWN_TIMEOUT_SECONDS = 30;

function isConfiguredKey(value: string | undefined, placeholder: string): value is string {
  const trimmed = value?.trim();
  return Boolean(trimmed && trimmed !== placeholder);
}

function getLighterModel(provider: ChatProviderId): string | null {
  const match = TIERED_FREE_MODELS.low.find((c) => c.provider === provider);
  return match?.model ?? null;
}

/**
 * Builds the ordered fallback chain from TIERED_FREE_MODELS (single source of truth):
 * - guest: low tier first (openai/gpt-oss-20b -> gemini low -> openrouter free)
 * - authenticated: Groq (120b -> 20b) -> Gemini (3.5-flash-lite -> 3.1-flash-lite) -> OpenRouter free.
 */
function chatProviders(mode: AssistantMode): ChatProvider[] {
  const groqKey = isConfiguredKey(process.env.GROQ_API_KEY, 'your_groq_api_key_here')
    ? process.env.GROQ_API_KEY!.trim()
    : null;
  const geminiKey = isConfiguredKey(process.env.GEMINI_API_KEY, 'your_gemini_api_key_here')
    ? process.env.GEMINI_API_KEY!.trim()
    : null;
  const openRouterKey = isConfiguredKey(
    process.env.OPENROUTER_API_KEY,
    'your_openrouter_api_key_here'
  )
    ? process.env.OPENROUTER_API_KEY!.trim()
    : null;

  const keyByProvider: Record<ChatProviderId, string | null> = {
    groq: groqKey,
    gemini: geminiKey,
    openrouter: openRouterKey,
  };

  const orderedSpecs =
    mode === 'guest'
      ? [
          ...TIERED_FREE_MODELS.low.filter((c) => c.provider === 'groq'),
          ...TIERED_FREE_MODELS.low.filter((c) => c.provider === 'gemini'),
          ...TIERED_FREE_MODELS.medium.filter((c) => c.provider === 'gemini'),
          ...TIERED_FREE_MODELS.medium.filter((c) => c.provider === 'openrouter'),
        ]
      : [
          ...TIERED_FREE_MODELS.high.filter((c) => c.provider === 'groq'),
          ...TIERED_FREE_MODELS.low.filter((c) => c.provider === 'groq'),
          ...TIERED_FREE_MODELS.medium.filter((c) => c.provider === 'gemini'),
          ...TIERED_FREE_MODELS.low.filter((c) => c.provider === 'gemini'),
          ...TIERED_FREE_MODELS.medium.filter((c) => c.provider === 'openrouter'),
        ];

  const groqOverride = process.env.GROQ_MODEL?.trim();
  const lowGroqModel = getLighterModel('groq');
  const seen = new Set<string>();
  const providers: ChatProvider[] = [];

  for (const spec of orderedSpecs) {
    const provider = spec.provider as ChatProviderId;
    const apiKey = keyByProvider[provider];
    if (!apiKey) continue;
    if (provider === 'groq' && groqOverride === lowGroqModel && spec.model !== lowGroqModel) {
      continue;
    }
    const id = `${provider}:${spec.model}`;
    if (seen.has(id)) continue;
    seen.add(id);

    const lighter = getLighterModel(provider);
    providers.push({
      provider,
      model: spec.model,
      apiKey,
      timeoutMs: Math.min(spec.timeoutMs, DEFAULT_ATTEMPT_TIMEOUT_MS),
      maxOutputTokens: spec.maxOutputTokens,
      isHeavy: Boolean(lighter && lighter !== spec.model),
    });
  }

  return providers;
}

function sanitizeHistoryForDispatch(history: ChatMessage[]): ChatMessage[] {
  return history.map((msg, idx) => {
    const shieldRes = protectOutboundPrompt(msg.content, {
      destinationId: 'gateway',
      blockHighRiskSecrets: false,
    });
    const redacted = shieldRes.allowed
      ? shieldRes.sanitizedText
      : redactSensitivePromptText(msg.content);
    if (msg.role === 'user' && idx === history.length - 1) {
      const check = runPolicyGuard(redacted);
      if (check.flags.includes('prompt_injection_pattern')) {
        return { role: msg.role, content: wrapWithNonceBoundary(check.sanitizedText) };
      }
      return { role: msg.role, content: check.sanitizedText };
    }
    return { role: msg.role, content: redacted };
  });
}

function fetchCompletion(
  history: ChatMessage[],
  attempt: ChatProvider,
  mode: AssistantMode,
  stream: boolean,
  deadline: AbortSignal
): Promise<Response> {
  deadline.throwIfAborted();
  const signal = AbortSignal.any([deadline, AbortSignal.timeout(attempt.timeoutMs)]);
  const systemPrompt = buildSystemPrompt(mode);
  const dispatchHistory = sanitizeHistoryForDispatch(history);

  if (attempt.provider === 'groq' || attempt.provider === 'openrouter') {
    const url =
      attempt.provider === 'groq'
        ? 'https://api.groq.com/openai/v1/chat/completions'
        : 'https://openrouter.ai/api/v1/chat/completions';
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${attempt.apiKey}`,
    };
    if (attempt.provider === 'openrouter') {
      headers['HTTP-Referer'] = 'https://astrasai.in';
      headers['X-Title'] = 'Astras AI Assistant';
    }
    return fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: attempt.model,
        messages: [{ role: 'system', content: systemPrompt }, ...dispatchHistory],
        temperature: 0.6,
        top_p: 0.95,
        max_tokens: mode === 'authenticated' ? 1536 : 900,
        stream,
        ...(stream ? { stream_options: { include_usage: true } } : {}),
        ...(attempt.provider === 'openrouter' ? { provider: { data_collection: 'deny' } } : {}),
      }),
      signal,
    });
  }

  const operation = stream ? 'streamGenerateContent?alt=sse' : 'generateContent';
  return fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(attempt.model)}:${operation}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': attempt.apiKey },
      body: JSON.stringify({
        contents: dispatchHistory.map((message) => ({
          role: message.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: message.content }],
        })),
        systemInstruction: { parts: [{ text: systemPrompt }] },
        generationConfig: { maxOutputTokens: mode === 'authenticated' ? 1024 : 768 },
      }),
      signal,
    }
  );
}

function geminiText(frame: ChatFrame): string {
  return extractGeminiText(frame);
}

function reportAttempt(
  attempt: ChatProvider,
  requestId: string,
  started: number,
  failure?: string,
  usage?: TokenUsage
): void {
  logAiTelemetry({
    requestId,
    route: '/api/ask',
    provider: attempt.provider,
    model: attempt.model,
    latencyMs: Date.now() - started,
    ok: !failure,
    fallbackReason: failure,
    usage,
  });
}

function frameUsage(frame: ChatFrame, provider: ChatProviderId): TokenUsage | undefined {
  return provider === 'gemini'
    ? readProviderUsage(frame.usageMetadata, GEMINI_USAGE_FIELDS)
    : readProviderUsage(frame.usage ?? frame.x_groq?.usage, COMPLETION_USAGE_FIELDS);
}

function trackTokens(provider: ChatProviderId, model: string, usage?: TokenUsage): void {
  const total = usage?.totalTokens;
  if (typeof total === 'number' && Number.isFinite(total) && total > 0) {
    void recordProviderTokens(provider, Math.round(total), model).catch(() => {});
  }
}

function buildCompletion(
  text: string,
  provider: ChatProviderId,
  ok: boolean,
  usage?: TokenUsage
): ChatReply {
  return usage ? { text, provider, ok, usage } : { text, provider, ok };
}

async function resolveCooldownOrShift(
  attempt: ChatProvider,
  mode: AssistantMode,
  nearLimit: boolean | undefined,
  tried: Set<string>,
  deadline: AbortSignal
): Promise<ChatProvider | null> {
  if (!nearLimit || mode !== 'guest' || !attempt.isHeavy) return attempt;
  const lighterModel = getLighterModel(attempt.provider);
  if (!lighterModel || lighterModel === attempt.model) return attempt;
  if (!isApprovedFreeModel(attempt.provider, lighterModel).allowed) return attempt;
  const lighterKey = `${attempt.provider}:${lighterModel}`;
  if (tried.has(lighterKey)) return null;
  const cooling = await isModelOnCooldown(attempt.provider, lighterModel).catch(() => false);
  if (cooling || deadline.aborted) return attempt;
  return { ...attempt, model: lighterModel, isHeavy: false };
}

export async function astrasResponder(
  history: ChatMessage[],
  requestId: string,
  mode: AssistantMode,
  deadline: AbortSignal,
  beforeAttempt?: () => Promise<void>
): Promise<ChatReply> {
  const trimmed = trimHistory(history);
  const tried = new Set<string>();

  for (const candidate of chatProviders(mode)) {
    if (deadline.aborted) break;
    const baseKey = `${candidate.provider}:${candidate.model}`;
    if (tried.has(baseKey)) continue;

    const cooling = await isModelOnCooldown(candidate.provider, candidate.model).catch(() => false);
    if (cooling) {
      reportAttempt(candidate, requestId, Date.now(), 'model_cooldown');
      continue;
    }

    await beforeAttempt?.();
    const started = Date.now();
    const budget = await reserveProviderCall(candidate.provider, deadline, 1, {
      model: candidate.model,
    });
    if (!budget.ok) {
      reportAttempt(candidate, requestId, started, budget.reason ?? 'provider_budget_exhausted');
      continue;
    }

    const attempt = await resolveCooldownOrShift(
      candidate,
      mode,
      budget.nearLimit,
      tried,
      deadline
    );
    if (!attempt) continue;
    tried.add(`${attempt.provider}:${attempt.model}`);

    try {
      const response = await fetchCompletion(trimmed, attempt, mode, false, deadline);
      if (!response.ok) {
        const status = response.status;
        const retryHeader = response.headers.get('retry-after');
        void response.body?.cancel().catch(() => {});
        reportAttempt(attempt, requestId, started, `http_${status}`);
        if (status === 429) {
          const secs = parseRetryAfterSeconds(retryHeader, COOLDOWN_429_SECONDS);
          void tripModelCooldown(attempt.provider, attempt.model, secs, 'http_429').catch(() => {});
          continue;
        }
        if (
          status === 503 ||
          status === 408 ||
          status === 504 ||
          status === 500 ||
          status === 502
        ) {
          const secs = parseRetryAfterSeconds(retryHeader, COOLDOWN_503_SECONDS);
          void tripModelCooldown(attempt.provider, attempt.model, secs, `http_${status}`).catch(
            () => {}
          );
          continue;
        }
        continue;
      }

      const data = (await response.json()) as ChatFrame;
      const text = (
        attempt.provider === 'gemini' ? geminiText(data) : data.choices?.[0]?.message?.content
      )?.trim();
      deadline.throwIfAborted();
      const usage = frameUsage(data, attempt.provider);
      trackTokens(attempt.provider, attempt.model, usage);
      const reason =
        attempt.provider === 'gemini'
          ? data.candidates?.[0]?.finishReason
          : data.choices?.[0]?.finish_reason;
      const truncated = reason === 'length' || reason === 'MAX_TOKENS';
      const ok = Boolean(text && (!reason || reason === 'stop' || reason === 'STOP'));
      reportAttempt(
        attempt,
        requestId,
        started,
        ok ? undefined : text ? (truncated ? 'truncated_graceful' : 'incomplete') : 'empty',
        usage
      );
      if (text) {
        const finalText = truncated
          ? `${text}\n\n*(Response reached maximum length — ask to continue for more.)*`
          : text;
        return buildCompletion(finalText, attempt.provider, ok, usage);
      }
    } catch (error) {
      if (deadline.aborted) {
        reportAttempt(attempt, requestId, started, 'caller_aborted');
        break;
      }
      const retryable = isRetryableProviderError(error, undefined, deadline);
      const isTimeout =
        error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError');
      reportAttempt(
        attempt,
        requestId,
        started,
        isTimeout ? 'provider_timeout' : retryable ? 'retryable_error' : 'completion_unconfirmed'
      );
      if (isTimeout) {
        void tripModelCooldown(
          attempt.provider,
          attempt.model,
          COOLDOWN_TIMEOUT_SECONDS,
          'timeout'
        ).catch(() => {});
      }
      if (!retryable) break;
    }
  }

  return { text: fallbackAnswer(trimmed.at(-1)?.content ?? ''), provider: 'fallback', ok: false };
}

async function* streamReplies(
  history: ChatMessage[],
  requestId: string,
  mode: AssistantMode,
  deadline: AbortSignal,
  complete: Completion,
  beforeAttempt?: () => Promise<void>
): AsyncGenerator<string> {
  const tried = new Set<string>();

  for (const candidate of chatProviders(mode)) {
    if (deadline.aborted) break;
    const baseKey = `${candidate.provider}:${candidate.model}`;
    if (tried.has(baseKey)) continue;

    const cooling = await isModelOnCooldown(candidate.provider, candidate.model).catch(() => false);
    if (cooling) {
      reportAttempt(candidate, requestId, Date.now(), 'model_cooldown');
      continue;
    }

    await beforeAttempt?.();
    const started = Date.now();
    const budget = await reserveProviderCall(candidate.provider, deadline, 1, {
      model: candidate.model,
    });
    if (!budget.ok) {
      reportAttempt(candidate, requestId, started, budget.reason ?? 'provider_budget_exhausted');
      continue;
    }

    const attempt = await resolveCooldownOrShift(
      candidate,
      mode,
      budget.nearLimit,
      tried,
      deadline
    );
    if (!attempt) continue;
    tried.add(`${attempt.provider}:${attempt.model}`);

    let text = '';
    let confirmed = false;
    let gracefulTruncationNote: string | null = null;
    let nonRetryableError = false;
    let usage: TokenUsage | undefined;

    try {
      const response = await fetchCompletion(history, attempt, mode, true, deadline);
      if (!response.ok || !response.body) {
        const status = response.status;
        const retryHeader = response.headers.get('retry-after');
        void response.body?.cancel().catch(() => {});
        reportAttempt(attempt, requestId, started, `stream_http_${status}`);
        if (status === 429) {
          const secs = parseRetryAfterSeconds(retryHeader, COOLDOWN_429_SECONDS);
          void tripModelCooldown(attempt.provider, attempt.model, secs, 'http_429').catch(() => {});
        } else if (
          status === 503 ||
          status === 408 ||
          status === 504 ||
          status === 500 ||
          status === 502
        ) {
          const secs = parseRetryAfterSeconds(retryHeader, COOLDOWN_503_SECONDS);
          void tripModelCooldown(attempt.provider, attempt.model, secs, `http_${status}`).catch(
            () => {}
          );
        }
        continue;
      }

      let finishReason: string | undefined;
      for await (const payload of readSseData(response.body)) {
        deadline.throwIfAborted();
        if (attempt.provider !== 'gemini' && payload === '[DONE]') {
          if (!finishReason || finishReason === 'stop') {
            confirmed = true;
          } else if (finishReason === 'length' && text) {
            gracefulTruncationNote =
              '\n\n*(Response reached maximum length — ask to continue for more.)*';
          }
          break;
        }
        const frame = JSON.parse(payload) as ChatFrame;
        if (frame.error) throw new Error('Provider stream error');
        const counts = frameUsage(frame, attempt.provider);
        if (counts) usage = { ...usage, ...counts };
        const delta =
          attempt.provider === 'gemini' ? geminiText(frame) : frame.choices?.[0]?.delta?.content;
        if (typeof delta === 'string' && (text || delta.trim())) {
          text += delta;
          yield delta;
        }
        if (attempt.provider !== 'gemini') {
          finishReason = frame.choices?.[0]?.finish_reason ?? finishReason;
        } else if (frame.candidates?.[0]?.finishReason) {
          const reason = frame.candidates[0].finishReason;
          if (reason === 'STOP') {
            confirmed = true;
          } else if (reason === 'MAX_TOKENS' && text) {
            gracefulTruncationNote =
              '\n\n*(Response reached maximum length — ask to continue for more.)*';
          } else if (reason === 'SAFETY' && text) {
            gracefulTruncationNote = '\n\n*(Response ended early due to safety guidelines.)*';
          }
          break;
        }
      }

      trackTokens(attempt.provider, attempt.model, usage);

      if (confirmed && text) {
        reportAttempt(attempt, requestId, started, undefined, usage);
        complete(buildCompletion(text, attempt.provider, true, usage));
        return;
      }
      if (gracefulTruncationNote && text) {
        yield gracefulTruncationNote;
        const finalText = `${text}${gracefulTruncationNote}`;
        reportAttempt(attempt, requestId, started, 'truncated_graceful', usage);
        complete(buildCompletion(finalText, attempt.provider, false, usage));
        return;
      }
    } catch (error) {
      if (deadline.aborted) {
        reportAttempt(attempt, requestId, started, 'caller_aborted', usage);
        if (text) {
          complete(buildCompletion(text, attempt.provider, false, usage));
          throw error;
        }
        break;
      }
      const retryable = isRetryableProviderError(error, undefined, deadline);
      nonRetryableError = !retryable;
      const isTimeout =
        error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError');
      if (isTimeout) {
        void tripModelCooldown(
          attempt.provider,
          attempt.model,
          COOLDOWN_TIMEOUT_SECONDS,
          'timeout'
        ).catch(() => {});
      }
    }

    reportAttempt(attempt, requestId, started, text ? 'stream_interrupted' : 'stream_empty', usage);
    if (text) {
      complete(buildCompletion(text, attempt.provider, false, usage));
      throw new Error('AI response stream interrupted');
    }
    if (nonRetryableError) break;
  }

  deadline.throwIfAborted();
  const text = fallbackAnswer(history.at(-1)?.content ?? '');
  complete({ text, provider: 'fallback', ok: false });
  yield text;
}

export function astrasStreamResponder(
  history: ChatMessage[],
  requestId: string,
  mode: AssistantMode,
  deadline: AbortSignal,
  complete: Completion,
  beforeAttempt?: () => Promise<void>
): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  const cancelled = new AbortController();
  const signal = AbortSignal.any([deadline, cancelled.signal]);
  const replies = streamReplies(
    trimHistory(history),
    requestId,
    mode,
    signal,
    complete,
    beforeAttempt
  );
  return new ReadableStream({
    async pull(controller) {
      const { done, value } = await replies.next();
      if (done) controller.close();
      else controller.enqueue(encoder.encode(value));
    },
    async cancel() {
      cancelled.abort();
      await replies.return(undefined);
    },
  });
}
