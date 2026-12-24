import type { ChatMessage } from '@/types';
import { buildSystemPrompt, type AssistantMode } from '@/lib/ai/knowledgeBase';
import { createSseStream, fallbackAnswer } from '@/lib/ai/streamUtils';
import { logAiTelemetry } from '@/lib/ai/telemetry';
import { MAX_CHAT_MESSAGES, MAX_CHAT_TOTAL_CHARS } from '@/lib/security/schemas';

const DEFAULT_GROQ_MODEL = 'openai/gpt-oss-120b';
const FALLBACK_GROQ_MODEL = 'openai/gpt-oss-20b';
const GEMINI_CHAT_MODEL = 'gemini-3.5-flash-lite';

export function trimHistory(
  history: ChatMessage[],
  maxTurns = MAX_CHAT_MESSAGES,
  maxTotalChars = MAX_CHAT_TOTAL_CHARS
): ChatMessage[] {
  const recent = history.slice(-maxTurns);
  const kept: ChatMessage[] = [];
  let total = 0;
  for (let i = recent.length - 1; i >= 0; i--) {
    const msg = recent[i];
    if (kept.length > 0 && total + msg.content.length > maxTotalChars) break;
    kept.unshift({
      role: msg.role,
      content: msg.content.slice(0, maxTotalChars),
    });
    total += msg.content.length;
  }
  return kept;
}

async function fetchGroqCompletion(
  history: ChatMessage[],
  apiKey: string,
  model: string,
  stream: boolean,
  mode: AssistantMode
): Promise<Response> {
  const messages = [
    { role: 'system' as const, content: buildSystemPrompt(mode) },
    ...history.map((msg) => ({ role: msg.role, content: msg.content })),
  ];

  return fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages,
      temperature: 0.6,
      top_p: 0.95,
      max_tokens: mode === 'authenticated' ? 1536 : 900,
      stream,
    }),
    signal: AbortSignal.timeout(25000),
  });
}

async function callGroq(
  history: ChatMessage[],
  apiKey: string,
  mode: AssistantMode,
  requestId: string
): Promise<string | null> {
  const primaryModel = process.env.GROQ_MODEL || DEFAULT_GROQ_MODEL;
  const modelsToTry =
    primaryModel === FALLBACK_GROQ_MODEL ? [primaryModel] : [primaryModel, FALLBACK_GROQ_MODEL];

  for (const model of modelsToTry) {
    const start = Date.now();
    try {
      const res = await fetchGroqCompletion(history, apiKey, model, false, mode);
      if (!res.ok) {
        logAiTelemetry({
          requestId,
          route: '/api/ask',
          provider: 'groq',
          model,
          latencyMs: Date.now() - start,
          ok: false,
          fallbackReason: `http_${res.status}`,
        });
        continue;
      }
      const data = (await res.json().catch(() => null)) as {
        choices?: Array<{ message?: { content?: string } }>;
      } | null;
      const text = data?.choices?.[0]?.message?.content?.trim();
      logAiTelemetry({
        requestId,
        route: '/api/ask',
        provider: 'groq',
        model,
        latencyMs: Date.now() - start,
        ok: Boolean(text),
        fallbackReason: text ? undefined : 'empty',
      });
      if (text) return text;
    } catch (err) {
      logAiTelemetry({
        requestId,
        route: '/api/ask',
        provider: 'groq',
        model,
        latencyMs: Date.now() - start,
        ok: false,
        fallbackReason: err instanceof Error ? err.name : 'fetch_error',
      });
    }
  }
  return null;
}

async function callGemini(
  history: ChatMessage[],
  apiKey: string,
  mode: AssistantMode,
  requestId: string
): Promise<string | null> {
  const start = Date.now();
  try {
    const contents = history.map((msg) => ({
      role: msg.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: msg.content }],
    }));

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_CHAT_MODEL}:generateContent`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          contents,
          systemInstruction: { parts: [{ text: buildSystemPrompt(mode) }] },
          generationConfig: { maxOutputTokens: mode === 'authenticated' ? 1024 : 768 },
        }),
        signal: AbortSignal.timeout(25000),
      }
    );

    if (!res.ok) {
      logAiTelemetry({
        requestId,
        route: '/api/ask',
        provider: 'gemini',
        model: GEMINI_CHAT_MODEL,
        latencyMs: Date.now() - start,
        ok: false,
        fallbackReason: `http_${res.status}`,
      });
      return null;
    }
    const data = (await res.json().catch(() => null)) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    } | null;
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    logAiTelemetry({
      requestId,
      route: '/api/ask',
      provider: 'gemini',
      model: GEMINI_CHAT_MODEL,
      latencyMs: Date.now() - start,
      ok: Boolean(text),
      fallbackReason: text ? undefined : 'empty',
    });
    return text || null;
  } catch (err) {
    logAiTelemetry({
      requestId,
      route: '/api/ask',
      provider: 'gemini',
      model: GEMINI_CHAT_MODEL,
      latencyMs: Date.now() - start,
      ok: false,
      fallbackReason: err instanceof Error ? err.name : 'fetch_error',
    });
    return null;
  }
}

export async function astrasResponder(
  history: ChatMessage[],
  requestId = 'internal',
  mode: AssistantMode = 'guest'
): Promise<string> {
  const trimmed = trimHistory(history);
  const last = trimmed[trimmed.length - 1]?.content ?? '';
  const groqKey = process.env.GROQ_API_KEY?.trim();
  const geminiKey = process.env.GEMINI_API_KEY?.trim();

  if (groqKey && groqKey !== 'your_groq_api_key_here') {
    const groqReply = await callGroq(trimmed, groqKey, mode, requestId);
    if (groqReply) return groqReply;
  }
  if (geminiKey && geminiKey !== 'your_gemini_api_key_here') {
    const geminiReply = await callGemini(trimmed, geminiKey, mode, requestId);
    if (geminiReply) return geminiReply;
  }
  return fallbackAnswer(last);
}

export async function astrasStreamResponder(
  history: ChatMessage[],
  requestId = 'internal',
  mode: AssistantMode = 'guest'
): Promise<ReadableStream<Uint8Array>> {
  const trimmed = trimHistory(history);
  const groqKey = process.env.GROQ_API_KEY?.trim();
  const geminiKey = process.env.GEMINI_API_KEY?.trim();

  if (groqKey && groqKey !== 'your_groq_api_key_here') {
    const primaryModel = process.env.GROQ_MODEL || DEFAULT_GROQ_MODEL;
    const modelsToTry =
      primaryModel === FALLBACK_GROQ_MODEL ? [primaryModel] : [primaryModel, FALLBACK_GROQ_MODEL];

    for (const model of modelsToTry) {
      const start = Date.now();
      try {
        const res = await fetchGroqCompletion(trimmed, groqKey, model, true, mode);
        if (!res.ok || !res.body) {
          logAiTelemetry({
            requestId,
            route: '/api/ask',
            provider: 'groq',
            model,
            latencyMs: Date.now() - start,
            ok: false,
            fallbackReason: `stream_http_${res.status}`,
          });
          continue;
        }
        logAiTelemetry({
          requestId,
          route: '/api/ask',
          provider: 'groq',
          model,
          latencyMs: Date.now() - start,
          ok: true,
        });
        return createSseStream(res.body, (json) => {
          const parsed = json as { choices?: Array<{ delta?: { content?: string } }> };
          return parsed?.choices?.[0]?.delta?.content;
        });
      } catch (err) {
        logAiTelemetry({
          requestId,
          route: '/api/ask',
          provider: 'groq',
          model,
          latencyMs: Date.now() - start,
          ok: false,
          fallbackReason: err instanceof Error ? err.name : 'stream_error',
        });
      }
    }
  }

  if (geminiKey && geminiKey !== 'your_gemini_api_key_here') {
    const start = Date.now();
    try {
      const contents = trimmed.map((msg) => ({
        role: msg.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: msg.content }],
      }));
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_CHAT_MODEL}:streamGenerateContent?alt=sse`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': geminiKey,
          },
          body: JSON.stringify({
            contents,
            systemInstruction: { parts: [{ text: buildSystemPrompt(mode) }] },
            generationConfig: { maxOutputTokens: mode === 'authenticated' ? 1024 : 768 },
          }),
          signal: AbortSignal.timeout(25000),
        }
      );
      if (res.ok && res.body) {
        logAiTelemetry({
          requestId,
          route: '/api/ask',
          provider: 'gemini',
          model: GEMINI_CHAT_MODEL,
          latencyMs: Date.now() - start,
          ok: true,
        });
        return createSseStream(res.body, (json) => {
          const parsed = json as {
            candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
          };
          return parsed?.candidates?.[0]?.content?.parts?.[0]?.text;
        });
      }
    } catch {
      // Fall through to deterministic reply
    }
  }

  const encoder = new TextEncoder();
  const fullReply = fallbackAnswer(trimmed[trimmed.length - 1]?.content ?? '');
  return new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(encoder.encode(fullReply));
      controller.close();
    },
  });
}
