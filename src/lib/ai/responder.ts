import type { ChatMessage } from '@/types';
import { trimHistory } from '@/lib/ai/chatHistory';
import { buildSystemPrompt, type AssistantMode } from '@/lib/ai/knowledgeBase';
import { fallbackAnswer, readSseData } from '@/lib/ai/streamUtils';
import { logAiTelemetry } from '@/lib/ai/telemetry';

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
  failure?: string
): void {
  logAiTelemetry({
    requestId,
    route: '/api/ask',
    provider: attempt.provider,
    model: attempt.model,
    latencyMs: Date.now() - started,
    ok: !failure,
    fallbackReason: failure,
  });
}

export async function astrasResponder(
  history: ChatMessage[],
  requestId: string,
  mode: AssistantMode,
  deadline: AbortSignal
): Promise<ChatReply> {
  const trimmed = trimHistory(history);
  for (const attempt of chatProviders()) {
    if (deadline.aborted) break;
    const started = Date.now();
    try {
      const response = await fetchCompletion(trimmed, attempt, mode, false, deadline);
      if (!response.ok) {
        void response.body?.cancel().catch(() => {});
        reportAttempt(attempt, requestId, started, `http_${response.status}`);
        continue;
      }
      const data = (await response.json()) as ChatFrame;
      const text = (
        attempt.provider === 'groq' ? data.choices?.[0]?.message?.content : geminiText(data)
      )?.trim();
      deadline.throwIfAborted();
      reportAttempt(attempt, requestId, started, text ? undefined : 'empty');
      if (text) return { text, provider: attempt.provider, ok: true };
    } catch {
      reportAttempt(attempt, requestId, started, 'completion_error');
    }
  }
  return { text: fallbackAnswer(trimmed.at(-1)?.content ?? ''), provider: 'fallback', ok: false };
}

async function* streamReplies(
  history: ChatMessage[],
  requestId: string,
  mode: AssistantMode,
  deadline: AbortSignal,
  complete: Completion
): AsyncGenerator<string> {
  for (const attempt of chatProviders()) {
    if (deadline.aborted) break;
    const started = Date.now();
    let text = '';
    let confirmed = false;
    try {
      const response = await fetchCompletion(history, attempt, mode, true, deadline);
      if (!response.ok || !response.body) {
        void response.body?.cancel().catch(() => {});
        reportAttempt(attempt, requestId, started, `stream_http_${response.status}`);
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
        reportAttempt(attempt, requestId, started);
        complete({ text, provider: attempt.provider, ok: true });
        return;
      }
    } catch {
      // Only try the next provider when no visible part of this reply has been sent.
    }
    reportAttempt(attempt, requestId, started, text ? 'stream_interrupted' : 'stream_empty');
    if (text) {
      complete({ text, provider: attempt.provider, ok: false });
      throw new Error('AI response stream interrupted');
    }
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
  complete: Completion
): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  const cancelled = new AbortController();
  const signal = AbortSignal.any([deadline, cancelled.signal]);
  const replies = streamReplies(trimHistory(history), requestId, mode, signal, complete);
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
