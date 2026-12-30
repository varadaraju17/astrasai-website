import { estimateTokenCount } from '@/lib/agent/orchestrator/compaction';
import { z } from 'zod';
import type { AgentSkillId } from '@/types';
import {
  COMPLETION_USAGE_FIELDS,
  GEMINI_USAGE_FIELDS,
  logAiTelemetry,
  parseRetryAfterSeconds,
  readProviderUsage,
} from '@/lib/ai/telemetry';
import {
  isModelOnCooldown,
  recordProviderTokens,
  reserveModelCall,
  tripModelCooldown,
} from '@/lib/security/providerBudget';
import { protectOutboundPrompt } from '@/lib/shield/egressGuard';

const intentSchema = z.object({
  skillId: z.enum([
    'chat',
    'fetch_url',
    'website_builder',
    'seo_snapshot',
    'invoice_auditor',
    'doc_studio',
    'brand_snapshot',
    'claim_evidence',
    'voice_studio',
    'rag_sandbox',
  ]),
  confidence: z.number().min(0).max(1),
  reason: z.string().max(160),
});

export interface SmartRouteResult {
  skillId: AgentSkillId;
  confidence: number;
  reason: string;
  provider: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

const ROUTING_SYSTEM_PROMPT = `Classify the user's request into ONE Astras AI skill. Return STRICT JSON only:
{"skillId":"chat|fetch_url|website_builder|seo_snapshot|invoice_auditor|doc_studio|brand_snapshot|claim_evidence|voice_studio|rag_sandbox","confidence":0.0,"reason":"short reason"}

Skills:
- seo_snapshot: audit a webpage's SEO, meta tags, headings, or technical score
- fetch_url: inspect/read content from a public website URL
- website_builder: design or build a landing page or website
- invoice_auditor: check invoices, receipts, expenses, duplicate charges, or spend spikes
- doc_studio: convert notes, text, CSV, or images into PDF, Excel, Word, or PowerPoint
- brand_snapshot: check whether AI assistants mention a brand or company
- claim_evidence: fact-check, verify quotes, or pull evidence links from a claim/transcript
- voice_studio: transcribe audio, convert voice to text, or turn text into speech/MP3
- rag_sandbox: upload FAQs/docs or test a grounded RAG chatbot
- chat: general questions, greetings, pricing, or anything ambiguous (confidence <= 0.6)`;

function parseJsonIntent(raw: string): z.infer<typeof intentSchema> | null {
  try {
    const cleaned = raw
      .trim()
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '');
    const parsed = intentSchema.safeParse(JSON.parse(cleaned));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/**
 * Lightweight LLM intent fallback called ONLY after deterministic routing
 * misses and auth + kill-switch + rate-limit checks have already passed.
 */
export async function classifyIntentWithLlm(
  message: string,
  options?: { signal?: AbortSignal; requestId?: string }
): Promise<SmartRouteResult | null> {
  const rawSnippet = message.trim().slice(0, 600);
  if (rawSnippet.length < 12) return null;
  const guard = protectOutboundPrompt(rawSnippet, {
    destinationId: 'groq',
    blockHighRiskSecrets: false,
  });
  if (!guard.allowed) return null;
  const snippet = guard.sanitizedText;
  const callerSignal = options?.signal;
  const requestId = options?.requestId || 'agent-router';
  if (callerSignal?.aborted) return null;

  const makeSignal = (timeoutMs: number) =>
    callerSignal
      ? AbortSignal.any([callerSignal, AbortSignal.timeout(timeoutMs)])
      : AbortSignal.timeout(timeoutMs);

  const maxOutputTokens = 256;
  const estimatedTokens = estimateTokenCount(ROUTING_SYSTEM_PROMPT + snippet) + maxOutputTokens;
  const groqKey = process.env.GROQ_API_KEY?.trim();
  if (groqKey && groqKey !== 'your_groq_api_key_here') {
    const cooling = await isModelOnCooldown('groq', 'openai/gpt-oss-20b').catch(() => false);
    const budget = !cooling
      ? await reserveModelCall('groq', 'openai/gpt-oss-20b', {
          signal: callerSignal,
          estimatedTokens,
        })
      : null;
    if (budget?.ok) {
      const started = Date.now();
      try {
        const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${groqKey}` },
          body: JSON.stringify({
            model: 'openai/gpt-oss-20b',
            messages: [
              { role: 'system', content: ROUTING_SYSTEM_PROMPT },
              { role: 'user', content: snippet },
            ],
            max_tokens: maxOutputTokens,
            temperature: 0,
            response_format: { type: 'json_object' },
          }),
          signal: makeSignal(7_000),
        });
        if (!res.ok) {
          void res.body?.cancel().catch(() => {});
          logAiTelemetry({
            requestId,
            route: '/api/agent/run:router',
            provider: 'groq',
            model: 'openai/gpt-oss-20b',
            latencyMs: Date.now() - started,
            ok: false,
            fallbackReason: `http_${res.status}`,
          });
          if (res.status === 429 || res.status === 503) {
            const secs = parseRetryAfterSeconds(res.headers.get('retry-after'), 45);
            void tripModelCooldown('groq', 'openai/gpt-oss-20b', secs, `http_${res.status}`).catch(
              () => {}
            );
          }
        } else {
          const data = (await res.json().catch(() => null)) as {
            choices?: Array<{ message?: { content?: string } }>;
            usage?: unknown;
          } | null;
          const usage = readProviderUsage(data?.usage, COMPLETION_USAGE_FIELDS);
          if (usage?.totalTokens && usage.totalTokens > 0) {
            await recordProviderTokens('groq', usage.totalTokens, 'openai/gpt-oss-20b').catch(
              () => {}
            );
          }
          const intent = parseJsonIntent(data?.choices?.[0]?.message?.content || '');
          logAiTelemetry({
            requestId,
            route: '/api/agent/run:router',
            provider: 'groq',
            model: 'openai/gpt-oss-20b',
            latencyMs: Date.now() - started,
            ok: Boolean(intent),
            fallbackReason: intent ? undefined : 'invalid_json',
            usage,
          });
          if (intent) {
            return {
              ...intent,
              provider: 'groq/gpt-oss-20b',
              promptTokens: usage?.promptTokens ?? 0,
              completionTokens: usage?.completionTokens ?? 0,
              totalTokens: usage?.totalTokens ?? 0,
            };
          }
        }
      } catch (err) {
        logAiTelemetry({
          requestId,
          route: '/api/agent/run:router',
          provider: 'groq',
          model: 'openai/gpt-oss-20b',
          latencyMs: Date.now() - started,
          ok: false,
          fallbackReason: err instanceof Error ? err.name : 'router_error',
        });
        if (callerSignal?.aborted) return null;
      }
    }
  }

  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  if (geminiKey && geminiKey !== 'your_gemini_api_key_here' && !callerSignal?.aborted) {
    const cooling = await isModelOnCooldown('gemini', 'gemini-3.5-flash-lite').catch(() => false);
    const budget = !cooling
      ? await reserveModelCall('gemini', 'gemini-3.5-flash-lite', {
          signal: callerSignal,
          estimatedTokens,
        })
      : null;
    if (budget?.ok) {
      const started = Date.now();
      try {
        const res = await fetch(
          'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-goog-api-key': geminiKey },
            body: JSON.stringify({
              contents: [
                {
                  role: 'user',
                  parts: [{ text: `${ROUTING_SYSTEM_PROMPT}\n\nUser request:\n${snippet}` }],
                },
              ],
              generationConfig: {
                maxOutputTokens,
                temperature: 0,
                responseMimeType: 'application/json',
              },
            }),
            signal: makeSignal(7_000),
          }
        );
        if (!res.ok) {
          void res.body?.cancel().catch(() => {});
          logAiTelemetry({
            requestId,
            route: '/api/agent/run:router',
            provider: 'gemini',
            model: 'gemini-3.5-flash-lite',
            latencyMs: Date.now() - started,
            ok: false,
            fallbackReason: `http_${res.status}`,
          });
          if (res.status === 429 || res.status === 503) {
            const secs = parseRetryAfterSeconds(res.headers.get('retry-after'), 45);
            void tripModelCooldown(
              'gemini',
              'gemini-3.5-flash-lite',
              secs,
              `http_${res.status}`
            ).catch(() => {});
          }
        } else {
          const data = (await res.json().catch(() => null)) as {
            candidates?: Array<{
              content?: { parts?: Array<{ text?: string; thought?: boolean }> };
            }>;
            usageMetadata?: unknown;
          } | null;
          const usage = readProviderUsage(data?.usageMetadata, GEMINI_USAGE_FIELDS);
          if (usage?.totalTokens && usage.totalTokens > 0) {
            await recordProviderTokens('gemini', usage.totalTokens, 'gemini-3.5-flash-lite').catch(
              () => {}
            );
          }
          const raw =
            data?.candidates?.[0]?.content?.parts
              ?.filter((p) => !p.thought && typeof p.text === 'string')
              .map((p) => p.text)
              .join('') ?? '';
          const intent = parseJsonIntent(raw);
          logAiTelemetry({
            requestId,
            route: '/api/agent/run:router',
            provider: 'gemini',
            model: 'gemini-3.5-flash-lite',
            latencyMs: Date.now() - started,
            ok: Boolean(intent),
            fallbackReason: intent ? undefined : 'invalid_json',
            usage,
          });
          if (intent) {
            return {
              ...intent,
              provider: 'gemini-3.5-flash-lite',
              promptTokens: usage?.promptTokens ?? 0,
              completionTokens: usage?.completionTokens ?? 0,
              totalTokens: usage?.totalTokens ?? 0,
            };
          }
        }
      } catch (err) {
        logAiTelemetry({
          requestId,
          route: '/api/agent/run:router',
          provider: 'gemini',
          model: 'gemini-3.5-flash-lite',
          latencyMs: Date.now() - started,
          ok: false,
          fallbackReason: err instanceof Error ? err.name : 'router_error',
        });
      }
    }
  }

  return null;
}
