import type { ChatMessage, TokenUsage } from '@/types';
import { trimHistory } from '@/lib/ai/chatHistory';
import { buildSystemPrompt, type AssistantMode } from '@/lib/ai/knowledgeBase';
import { fallbackAnswer, readSseData } from '@/lib/ai/streamUtils';
import {
  COMPLETION_USAGE_FIELDS,
  GEMINI_USAGE_FIELDS,
  isPreDispatchFailure,
  logAiTelemetry,
  readProviderUsage,
} from '@/lib/ai/telemetry';
import { reserveProviderCall } from '@/lib/security/providerBudget';

export { trimHistory } from '@/lib/ai/chatHistory';

const DEFAULT_GROQ_MODEL = 'openai/gpt-oss-120b';
const FALLBACK_GROQ_MODEL = 'openai/gpt-oss-20b';
const GEMINI_CHAT_MODEL = 'gemini-3.5-flash-lite';
const ATTEMPT_TIMEOUT_MS = 8000;

interface ChatProvider {
  provider: 'groq' | 'gemini';
  model: string;
  apiKey: string;
}

interface ChatReply {
  text: string;
  provider: ChatProvider['provider'] | 'fallback';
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

function chatProviders(): ChatProvider[] {
  const groqKey = process.env.GROQ_API_KEY?.trim();
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const providers: ChatProvider[] = [];
  if (groqKey && groqKey !== 'your_groq_api_key_here') {
    if (process.env.GROQ_MODEL?.trim() !== FALLBACK_GROQ_MODEL) {
      providers.push({ provider: 'groq', model: DEFAULT_GROQ_MODEL, apiKey: groqKey });
    }
    providers.push({ provider: 'groq', model: FALLBACK_GROQ_MODEL, apiKey: groqKey });
  }
  if (geminiKey && geminiKey !== 'your_gemini_api_key_here') {
    providers.push({ provider: 'gemini', model: GEMINI_CHAT_MODEL, apiKey: geminiKey });
  }
  return providers;
}

function fetchCompletion(
  history: ChatMessage[],
  attempt: ChatProvider,
  mode: AssistantMode,
  stream: boolean,
  deadline: AbortSignal
): Promise<Response> {
  deadline.throwIfAborted();
  const signal = AbortSignal.any([deadline, AbortSignal.timeout(ATTEMPT_TIMEOUT_MS)]);
  const systemPrompt = buildSystemPrompt(mode);
  if (attempt.provider === 'groq') {
    return fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${attempt.apiKey}` },
      body: JSON.stringify({
        model: attempt.model,
        messages: [{ role: 'system', content: systemPrompt }, ...history],
        temperature: 0.6,
        top_p: 0.95,
        max_tokens: mode === 'authenticated' ? 1536 : 900,
        stream,
      }),
      signal,
    });
  }

  const operation = stream ? 'streamGenerateContent?alt=sse' : 'generateContent';
  return fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${attempt.model}:${operation}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': attempt.apiKey },
      body: JSON.stringify({
        contents: history.map((message) => ({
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
  return (
    frame.candidates?.[0]?.content?.parts
      ?.filter((part) => !part.thought && typeof part.text === 'string')
      .map((part) => part.text)
      .join('') ?? ''
  );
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

function frameUsage(frame: ChatFrame, provider: ChatProvider['provider']): TokenUsage | undefined {
  return provider === 'groq'
    ? readProviderUsage(frame.usage ?? frame.x_groq?.usage, COMPLETION_USAGE_FIELDS)
    : readProviderUsage(frame.usageMetadata, GEMINI_USAGE_FIELDS);
}

export async function astrasResponder(
  history: ChatMessage[],
  requestId: string,
  mode: AssistantMode,
  deadline: AbortSignal,
  beforeAttempt?: () => Promise<void>
): Promise<ChatReply> {
  const trimmed = trimHistory(history);
  for (const attempt of chatProviders()) {
    if (deadline.aborted) break;
    await beforeAttempt?.();
    const started = Date.now();
    const budget = await reserveProviderCall(attempt.provider, deadline);
    if (!budget.ok) {
      reportAttempt(attempt, requestId, started, 'provider_budget_exhausted');
      continue;
    }
    try {
      const response = await fetchCompletion(trimmed, attempt, mode, false, deadline);
      if (!response.ok) {
        void response.body?.cancel().catch(() => {});
        reportAttempt(attempt, requestId, started, `http_${response.status}`);
        if (response.status === 408 || response.status === 504) break;
        continue;
      }
      const data = (await response.json()) as ChatFrame;
      const text = (
        attempt.provider === 'groq' ? data.choices?.[0]?.message?.content : geminiText(data)
      )?.trim();
      deadline.throwIfAborted();
      const usage = frameUsage(data, attempt.provider);
      const reason =
        attempt.provider === 'groq'
          ? data.choices?.[0]?.finish_reason
          : data.candidates?.[0]?.finishReason;
      const ok = Boolean(text && (!reason || reason === 'stop' || reason === 'STOP'));
      reportAttempt(
        attempt,
        requestId,
        started,
        ok ? undefined : text ? 'incomplete' : 'empty',
        usage
      );
      if (text) return { text, provider: attempt.provider, ok, usage };
    } catch (error) {
      const safe = isPreDispatchFailure(error);
      reportAttempt(attempt, requestId, started, safe ? 'pre_dispatch' : 'completion_unconfirmed');
      if (!safe) break;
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
  for (const attempt of chatProviders()) {
    if (deadline.aborted) break;
    await beforeAttempt?.();
    const started = Date.now();
    const budget = await reserveProviderCall(attempt.provider, deadline);
    if (!budget.ok) {
      reportAttempt(attempt, requestId, started, 'provider_budget_exhausted');
      continue;
    }
    let text = '';
    let confirmed = false;
    let unknown = false;
    let usage: TokenUsage | undefined;
    try {
      const response = await fetchCompletion(history, attempt, mode, true, deadline);
      if (!response.ok || !response.body) {
        void response.body?.cancel().catch(() => {});
        reportAttempt(attempt, requestId, started, `stream_http_${response.status}`);
        if (response.status === 408 || response.status === 504) break;
        continue;
      }
      let finishReason: string | undefined;
      for await (const payload of readSseData(response.body)) {
        deadline.throwIfAborted();
        if (attempt.provider === 'groq' && payload === '[DONE]') {
          confirmed = !finishReason || finishReason === 'stop';
          break;
        }
        const frame = JSON.parse(payload) as ChatFrame;
        if (frame.error) throw new Error('Provider stream error');
        const counts = frameUsage(frame, attempt.provider);
        if (counts) usage = { ...usage, ...counts };
        const delta =
          attempt.provider === 'groq' ? frame.choices?.[0]?.delta?.content : geminiText(frame);
        if (typeof delta === 'string' && (text || delta.trim())) {
          text += delta;
          yield delta;
        }
        if (attempt.provider === 'groq') {
          finishReason = frame.choices?.[0]?.finish_reason ?? finishReason;
        } else if (frame.candidates?.[0]?.finishReason) {
          confirmed = frame.candidates[0].finishReason === 'STOP';
          break;
        }
      }

      if (confirmed && text) {
        reportAttempt(attempt, requestId, started, undefined, usage);
        complete({ text, provider: attempt.provider, ok: true, usage });
        return;
      }
    } catch (error) {
      unknown = !isPreDispatchFailure(error);
    }
    reportAttempt(attempt, requestId, started, text ? 'stream_interrupted' : 'stream_empty', usage);
    if (text) {
      complete({ text, provider: attempt.provider, ok: false, usage });
      throw new Error('AI response stream interrupted');
    }
    if (unknown) break;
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
