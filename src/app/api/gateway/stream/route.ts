import { NextResponse } from 'next/server';
import { z } from 'zod';
import { redactPiiText } from '@/lib/agent/rag/piiGuard';
import {
  estimateShadowCostUsd,
  findGatewayModel,
  type GatewayModelSpec,
} from '@/lib/ai/gateway/modelRegistry';
import { extractGeminiText } from '@/lib/ai/geminiText';
import {
  isKnownFreeModel,
  recordModelHealthSample,
  selectHealthyFreeModel,
} from '@/lib/ai/healthRouter';
import { getPromptVersion } from '@/lib/ai/promptRegistry';
import { getSemanticCache, setSemanticCache } from '@/lib/ai/semanticCache';
import { readSseData } from '@/lib/ai/streamUtils';
import {
  COMPLETION_USAGE_FIELDS,
  GEMINI_USAGE_FIELDS,
  isRetryableProviderError,
  logAiTelemetry,
  parseRetryAfterSeconds,
  readProviderUsage,
} from '@/lib/ai/telemetry';
import { requireActiveUser } from '@/lib/auth/authorize';
import { computeTtftMs, recordGatewayLatencySample } from '@/lib/observability/metrics';
import {
  forbiddenOriginResponse,
  getRequestId,
  isAllowedOrigin,
  payloadTooLargeResponse,
  rateLimitedResponse,
  readJsonWithLimit,
} from '@/lib/security/http';
import {
  isFreeOnlyMode,
  recordProviderTokens,
  reserveModelCall,
  resolveActualCostUsd,
  tripModelCooldown,
} from '@/lib/security/providerBudget';
import { checkRateLimit, getUtcDayBucket } from '@/lib/security/rateLimit';
import { isRoleAtLeast } from '@/lib/workspace/rbac';
import { getWorkspaceForMember } from '@/lib/workspace/store';
import type { TokenUsage } from '@/types';

export const runtime = 'nodejs';
export const maxDuration = 30;

const STREAM_ATTEMPT_TIMEOUT_MS = 22_000;

const gatewayStreamSchema = z.object({
  prompt: z.string().trim().min(1).max(6_000),
  systemPrompt: z.string().trim().max(2_000).optional(),
  taskId: z.enum(['chat', 'rag_qa', 'seo_audit', 'invoice_audit', 'brain_plan']).optional(),
  promptVersion: z.string().trim().max(32).optional(),
  preferredModelId: z.string().trim().max(80).optional(),
  tier: z.enum(['low', 'medium', 'high']).optional(),
  temperature: z.number().min(0).max(1.5).optional(),
  topP: z.number().min(0.05).max(1).optional(),
  maxTokens: z.number().int().min(64).max(2_048).optional(),
  jsonMode: z.boolean().optional().default(false),
  confidentialOnly: z.boolean().optional().default(false),
  isConfidential: z.boolean().optional().default(false),
  workspaceId: z
    .string()
    .trim()
    .max(80)
    .regex(/^[\w-]+$/)
    .optional(),
  aclTag: z.string().trim().min(1).max(80).optional(),
  cacheTtlSeconds: z.number().int().min(0).max(86_400).optional(),
});

interface CachedStreamPayload {
  text: string;
  modelId: string;
  provider: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

interface UpstreamFrame {
  choices?: Array<{
    delta?: { content?: string };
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

function encodeSseEvent(payload: Record<string, unknown>): Uint8Array {
  return new TextEncoder().encode(`data: ${JSON.stringify(payload)}\n\n`);
}

function sseResponse(
  stream: ReadableStream<Uint8Array>,
  requestId: string,
  cacheStatus: string
): Response {
  return new Response(stream, {
    status: 200,
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-store, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
      'X-Cache': cacheStatus,
      'X-Request-Id': requestId,
    },
  });
}

async function openUpstreamStream(params: {
  spec: GatewayModelSpec;
  prompt: string;
  systemPrompt?: string;
  temperature: number;
  topP: number;
  maxTokens: number;
  jsonMode: boolean;
  signal: AbortSignal;
}): Promise<Response> {
  const { spec, prompt, systemPrompt, temperature, topP, maxTokens, jsonMode, signal } = params;
  const cappedMaxTokens = Math.min(maxTokens, spec.maxOutputTokens);

  if (spec.provider === 'groq' || spec.provider === 'openrouter') {
    const url =
      spec.provider === 'groq'
        ? 'https://api.groq.com/openai/v1/chat/completions'
        : 'https://openrouter.ai/api/v1/chat/completions';
    const apiKey =
      spec.provider === 'groq'
        ? process.env.GROQ_API_KEY?.trim() || ''
        : process.env.OPENROUTER_API_KEY?.trim() || '';
    const messages = [
      ...(systemPrompt ? [{ role: 'system', content: systemPrompt }] : []),
      { role: 'user', content: prompt },
    ];
    return fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
        ...(spec.provider === 'openrouter'
          ? { 'HTTP-Referer': 'https://astrasai.in', 'X-Title': 'Astras AI Gateway' }
          : {}),
      },
      body: JSON.stringify({
        model: spec.model,
        messages,
        temperature,
        top_p: topP,
        max_tokens: cappedMaxTokens,
        stream: true,
        stream_options: { include_usage: true },
        ...(jsonMode && spec.supportsJsonMode ? { response_format: { type: 'json_object' } } : {}),
        ...(spec.provider === 'openrouter' ? { provider: { data_collection: 'deny' } } : {}),
      }),
      signal,
    });
  }

  if (spec.provider === 'gemini') {
    const apiKey = process.env.GEMINI_API_KEY?.trim() || '';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(spec.model)}:streamGenerateContent?alt=sse`;
    return fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        ...(systemPrompt ? { systemInstruction: { parts: [{ text: systemPrompt }] } } : {}),
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          temperature,
          topP,
          maxOutputTokens: cappedMaxTokens,
          ...(jsonMode ? { responseMimeType: 'application/json' } : {}),
        },
      }),
      signal,
    });
  }

  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim() || '';
  const apiToken =
    process.env.CLOUDFLARE_AI_API_TOKEN?.trim() || process.env.CLOUDFLARE_API_TOKEN?.trim() || '';
  const messages = [
    ...(systemPrompt ? [{ role: 'system', content: systemPrompt }] : []),
    { role: 'user', content: prompt },
  ];
  return fetch(
    `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/run/${spec.model}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiToken}` },
      body: JSON.stringify({
        messages,
        temperature,
        top_p: topP,
        max_tokens: cappedMaxTokens,
        stream: true,
      }),
      signal,
    }
  );
}

function extractStreamDelta(
  provider: GatewayModelSpec['provider'],
  payload: string
): { delta: string; usage?: TokenUsage; done: boolean; finished?: boolean } {
  if (payload === '[DONE]') return { delta: '', done: true };
  const frame = JSON.parse(payload) as UpstreamFrame & { response?: string };
  if (frame.error) throw new Error('Upstream provider stream error');

  if (provider === 'gemini') {
    const usage = readProviderUsage(frame.usageMetadata, GEMINI_USAGE_FIELDS);
    const delta = extractGeminiText(frame);
    const finished = Boolean(frame.candidates?.[0]?.finishReason);
    return { delta, usage, done: finished };
  }

  if (provider === 'cloudflare') {
    const delta = typeof frame.response === 'string' ? frame.response : '';
    return { delta, done: false };
  }

  const usage = readProviderUsage(frame.usage ?? frame.x_groq?.usage, COMPLETION_USAGE_FIELDS);
  const delta = frame.choices?.[0]?.delta?.content ?? '';
  const finishReason = frame.choices?.[0]?.finish_reason;
  // Compatible providers can deliver usage in a separate frame after finish_reason.
  return { delta, usage, done: false, finished: Boolean(finishReason) };
}

export async function POST(req: Request): Promise<Response> {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();
  const auth = await requireActiveUser(req);
  if ('response' in auth && auth.response) return auth.response;

  const isAdmin = auth.user.role === 'admin';
  const dailyLimit = isAdmin ? 200 : auth.user.plan === 'pro' ? 60 : 15;
  const quota = await checkRateLimit(
    `gw-stream-day:${getUtcDayBucket()}`,
    auth.user.uid,
    dailyLimit,
    86_400,
    req.signal,
    { failClosed: true }
  );
  if (!quota.ok) {
    return rateLimitedResponse('Daily AI Gateway stream quota reached.', quota.retryAfter);
  }

  const body = await readJsonWithLimit(req, 16_384);
  if (!body.ok) {
    return body.reason === 'too_large'
      ? payloadTooLargeResponse()
      : NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const parsed = gatewayStreamSchema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid gateway stream request.' }, { status: 400 });
  }

  let effectiveConfidential = Boolean(parsed.data.confidentialOnly || parsed.data.isConfidential);
  if (parsed.data.workspaceId) {
    const summary = await getWorkspaceForMember(parsed.data.workspaceId, auth.user.uid, isAdmin);
    if (!summary) {
      return NextResponse.json({ error: 'Workspace not found.' }, { status: 404 });
    }
    if (!isRoleAtLeast(summary.role, 'editor')) {
      return NextResponse.json({ error: 'Workspace editor role required.' }, { status: 403 });
    }
    effectiveConfidential =
      effectiveConfidential || Boolean(summary.workspace.quota?.confidentialOnly);
  }

  if (parsed.data.preferredModelId) {
    const preferredSpec = findGatewayModel(parsed.data.preferredModelId);
    const allowedFree = isKnownFreeModel(parsed.data.preferredModelId, {
      isConfidential: effectiveConfidential,
    });
    if (!preferredSpec || !allowedFree) {
      return NextResponse.json(
        {
          error:
            effectiveConfidential && preferredSpec
              ? 'Requested model is not permitted for confidential prompts.'
              : 'Paid or unapproved model blocked; strict free-only policy is active.',
          actualCostUsd: resolveActualCostUsd(),
        },
        { status: 403 }
      );
    }
    if (parsed.data.jsonMode && !preferredSpec.supportsJsonMode) {
      return NextResponse.json(
        { error: 'Requested model does not support jsonMode.' },
        { status: 400 }
      );
    }
  }

  if (!isFreeOnlyMode()) {
    // Defense-in-depth: gateway stream enforces zero paid inference even if env drifts.
    return NextResponse.json(
      { error: 'Paid inference is disabled for /api/gateway/stream.', actualCostUsd: null },
      { status: 403 }
    );
  }

  const promptSpec = parsed.data.taskId
    ? getPromptVersion(parsed.data.taskId, parsed.data.promptVersion)
    : null;
  const rawSystemPrompt = parsed.data.systemPrompt ?? promptSpec?.systemPrompt;
  const effectiveTier = parsed.data.tier ?? promptSpec?.tokenBudgetHint.recommendedTier;
  const jsonMode = Boolean(parsed.data.jsonMode);

  const safePrompt = redactPiiText(parsed.data.prompt).redactedText;
  const safeSystem = rawSystemPrompt ? redactPiiText(rawSystemPrompt).redactedText : undefined;

  const selection = await selectHealthyFreeModel({
    preferredModelId: parsed.data.preferredModelId,
    tier: effectiveTier,
    isConfidential: effectiveConfidential,
    requireJsonMode: jsonMode,
  });

  if (!selection.selected || selection.ranked.length === 0) {
    return NextResponse.json(
      {
        error: effectiveConfidential
          ? 'No zero-training free provider is currently available for confidential prompts.'
          : 'No healthy free-tier AI provider is currently available.',
        costStatus: selection.costStatus,
        actualCostUsd: selection.actualCostUsd,
      },
      { status: 503 }
    );
  }

  const requestId = getRequestId(req);
  const { temperature = 0.4, topP = 0.95, maxTokens = 1_024 } = parsed.data;
  const cacheTtlSeconds = parsed.data.cacheTtlSeconds ?? 600;
  const cacheParams = {
    workspaceId: parsed.data.workspaceId ?? null,
    aclTag: `user:${encodeURIComponent(auth.user.uid)}`,
    modelId: selection.selected.id,
    query: safePrompt,
    systemPrompt: safeSystem,
    jsonMode,
    promptVersion: `stream-v2/${promptSpec?.version ?? 'default'}/${temperature}/${topP}/${maxTokens}`,
  };

  if (req.signal.aborted) {
    return NextResponse.json({ error: 'Request aborted.' }, { status: 499 });
  }

  const cached =
    cacheTtlSeconds > 0
      ? await getSemanticCache<CachedStreamPayload>(cacheParams, {
          confidentialOnly: effectiveConfidential,
          signal: req.signal,
        })
      : null;
  if (req.signal.aborted) {
    return NextResponse.json({ error: 'Request aborted.' }, { status: 499 });
  }
  if (cached) {
    const cachedStream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(
          encodeSseEvent({
            type: 'meta',
            requestId,
            modelId: cached.value.modelId,
            provider: cached.value.provider,
            cached: true,
            matchType: cached.matchType,
            jsonMode,
            costStatus: selection.costStatus,
            actualCostUsd: selection.actualCostUsd,
          })
        );
        controller.enqueue(encodeSseEvent({ type: 'delta', text: cached.value.text, index: 0 }));
        controller.enqueue(
          encodeSseEvent({
            type: 'done',
            cached: true,
            modelId: cached.value.modelId,
            provider: cached.value.provider,
            latencyMs: 0,
            ttftMs: 0,
            promptTokens: cached.value.promptTokens,
            completionTokens: cached.value.completionTokens,
            totalTokens: cached.value.totalTokens,
            costStatus: selection.costStatus,
            actualCostUsd: selection.actualCostUsd,
          })
        );
        controller.close();
      },
    });
    return sseResponse(cachedStream, requestId, 'HIT');
  }

  const candidates = selection.ranked.map((r) => r.spec);
  const streamAbort = new AbortController();

  const onCallerAbort = () => streamAbort.abort();
  req.signal.addEventListener('abort', onCallerAbort, { once: true });

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;
      const safeEnqueue = (payload: Record<string, unknown>) => {
        if (closed || req.signal.aborted || streamAbort.signal.aborted) return;
        controller.enqueue(encodeSseEvent(payload));
      };
      const safeClose = () => {
        if (closed) return;
        closed = true;
        req.signal.removeEventListener('abort', onCallerAbort);
        try {
          controller.close();
        } catch {
          // Stream already closed by client cancellation.
        }
      };

      try {
        for (const spec of candidates) {
          if (req.signal.aborted || streamAbort.signal.aborted) break;
          const estTokens =
            Math.ceil((safePrompt.length + (safeSystem?.length ?? 0)) / 4) + maxTokens;
          const budget = await reserveModelCall(spec.provider, spec.model, {
            signal: streamAbort.signal,
            estimatedTokens: estTokens,
            isConfidential: effectiveConfidential,
          });
          if (!budget.ok) continue;

          const startedAtMs = Date.now();
          let firstTokenAtMs: number | null = null;
          let fullText = '';
          let deltaIndex = 0;
          let usage: TokenUsage | undefined;
          let finished = false;

          const attemptSignal = AbortSignal.any([
            streamAbort.signal,
            AbortSignal.timeout(STREAM_ATTEMPT_TIMEOUT_MS),
          ]);

          try {
            const upstream = await openUpstreamStream({
              spec,
              prompt: safePrompt,
              systemPrompt: safeSystem,
              temperature,
              topP,
              maxTokens,
              jsonMode,
              signal: attemptSignal,
            });

            if (!upstream.ok || !upstream.body) {
              const retryAfter = upstream.headers.get('retry-after');
              void upstream.body?.cancel().catch(() => {});
              const latencyMs = Date.now() - startedAtMs;
              recordModelHealthSample({
                modelId: spec.id,
                latencyMs,
                ok: false,
                status: upstream.status,
              });
              logAiTelemetry({
                requestId,
                route: '/api/gateway/stream',
                provider: spec.provider,
                model: spec.model,
                latencyMs,
                ok: false,
                fallbackReason: `http_${upstream.status}`,
              });
              if (upstream.status === 429 || upstream.status === 503) {
                const secs = parseRetryAfterSeconds(retryAfter, 45);
                await tripModelCooldown(
                  spec.provider,
                  spec.model,
                  secs,
                  `http_${upstream.status}`
                ).catch(() => {});
              }
              continue;
            }

            for await (const payload of readSseData(upstream.body)) {
              if (req.signal.aborted || streamAbort.signal.aborted) break;
              const chunk = extractStreamDelta(spec.provider, payload);
              if (chunk.usage) usage = { ...usage, ...chunk.usage };
              finished ||= Boolean(chunk.finished || chunk.done);
              if (chunk.delta) {
                if (firstTokenAtMs === null) {
                  firstTokenAtMs = Date.now();
                  safeEnqueue({
                    type: 'meta',
                    requestId,
                    modelId: spec.id,
                    provider: spec.provider,
                    cached: false,
                    jsonMode,
                    costStatus: selection.costStatus,
                    actualCostUsd: selection.actualCostUsd,
                  });
                }
                fullText += chunk.delta;
                safeEnqueue({ type: 'delta', text: chunk.delta, index: deltaIndex++ });
              }
              if (chunk.done) break;
            }

            if (req.signal.aborted || streamAbort.signal.aborted) {
              safeClose();
              return;
            }

            const latencyMs = Date.now() - startedAtMs;
            const ttftMs = computeTtftMs(startedAtMs, firstTokenAtMs);
            const promptTokens = usage?.promptTokens ?? 0;
            const completionTokens = usage?.completionTokens ?? 0;
            const totalTokens = usage?.totalTokens ?? promptTokens + completionTokens;
            const completed = finished && Boolean(fullText);

            recordGatewayLatencySample(latencyMs);
            recordModelHealthSample({
              modelId: spec.id,
              latencyMs,
              ttftMs,
              ok: completed,
            });
            if (totalTokens > 0) {
              await recordProviderTokens(spec.provider, totalTokens, spec.model).catch(() => {});
            }
            logAiTelemetry({
              requestId,
              route: '/api/gateway/stream',
              provider: spec.provider,
              model: spec.model,
              latencyMs,
              ok: completed,
              ...(finished ? {} : { fallbackReason: 'incomplete_stream' }),
              usage,
            });

            if (completed) {
              if (!effectiveConfidential && cacheTtlSeconds > 0) {
                await setSemanticCache<CachedStreamPayload>(
                  { ...cacheParams, modelId: spec.id },
                  {
                    text: fullText,
                    modelId: spec.id,
                    provider: spec.provider,
                    promptTokens,
                    completionTokens,
                    totalTokens,
                  },
                  { ttlSeconds: cacheTtlSeconds, confidentialOnly: effectiveConfidential }
                ).catch(() => {});
              }

              safeEnqueue({
                type: 'done',
                cached: false,
                modelId: spec.id,
                provider: spec.provider,
                latencyMs,
                ttftMs,
                promptTokens,
                completionTokens,
                totalTokens,
                shadowCostUsd: estimateShadowCostUsd(spec, promptTokens, completionTokens),
                actualCostUsd: selection.actualCostUsd,
                costStatus: selection.costStatus,
              });
              safeClose();
              return;
            }
            if (firstTokenAtMs !== null) break;
          } catch (err) {
            if (req.signal.aborted || streamAbort.signal.aborted) {
              safeClose();
              return;
            }
            const latencyMs = Date.now() - startedAtMs;
            recordModelHealthSample({ modelId: spec.id, latencyMs, ok: false });
            logAiTelemetry({
              requestId,
              route: '/api/gateway/stream',
              provider: spec.provider,
              model: spec.model,
              latencyMs,
              ok: false,
              fallbackReason: 'stream_error',
            });
            if (firstTokenAtMs !== null || !isRetryableProviderError(err, undefined, req.signal)) {
              break;
            }
          }
        }

        if (!req.signal.aborted && !streamAbort.signal.aborted) {
          safeEnqueue({
            type: 'error',
            error: 'The AI response could not be completed. Please try again.',
            costStatus: selection.costStatus,
            actualCostUsd: selection.actualCostUsd,
          });
        }
      } finally {
        safeClose();
      }
    },
    cancel() {
      streamAbort.abort();
      req.signal.removeEventListener('abort', onCallerAbort);
    },
  });

  return sseResponse(stream, requestId, 'MISS');
}
