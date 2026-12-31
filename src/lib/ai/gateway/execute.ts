import { extractGeminiText } from '@/lib/ai/geminiText';
import {
  COMPLETION_USAGE_FIELDS,
  GEMINI_USAGE_FIELDS,
  logAiTelemetry,
  parseRetryAfterSeconds,
  readProviderUsage,
} from '@/lib/ai/telemetry';
import { recordGatewayLatencySample } from '@/lib/observability/metrics';
import {
  recordProviderTokens,
  reserveModelCall,
  resolveActualCostUsd,
  tripModelCooldown,
} from '@/lib/security/providerBudget';
import { estimateShadowCostUsd, type GatewayModelSpec } from '@/lib/ai/gateway/modelRegistry';
import { selectGatewayCandidates } from '@/lib/ai/gateway/router';
import type { GeminiFunctionDeclaration, OpenAiToolSpec } from '@/lib/ai/nativeToolCalling';
import { protectOutboundPrompt } from '@/lib/shield/egressGuard';
import type { ModelTier } from '@/lib/ai/tieredModels';

export interface OpenAiToolCallPayload {
  id?: string;
  function?: { name?: string; arguments?: unknown };
}

export interface GeminiPartPayload {
  text?: string;
  thought?: boolean;
  functionCall?: { name?: string; args?: unknown };
}

export interface GatewayChatRequest {
  prompt: string;
  systemPrompt?: string;
  preferredModelId?: string;
  tier?: ModelTier;
  temperature?: number;
  topP?: number;
  maxTokens?: number;
  jsonMode?: boolean;
  isConfidential?: boolean;
  openAiTools?: OpenAiToolSpec[];
  geminiDeclarations?: GeminiFunctionDeclaration[];
  requestId?: string;
  signal?: AbortSignal;
}

export interface GatewayChatResponse {
  ok: boolean;
  text: string;
  modelId: string;
  provider: string;
  latencyMs: number;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  shadowCostUsd: number;
  actualCostUsd: number | null;
  currency?: 'USD';
  openAiToolCalls?: OpenAiToolCallPayload[];
  geminiParts?: GeminiPartPayload[];
  error?: string;
  status?: number;
}

function estimateRoughTokens(text: string): number {
  const trimmed = text.trim();
  return trimmed ? Math.ceil(trimmed.length / 4) : 0;
}

async function callOpenAiCompatible(params: {
  url: string;
  apiKey: string;
  spec: GatewayModelSpec;
  prompt: string;
  systemPrompt?: string;
  temperature: number;
  topP: number;
  maxTokens: number;
  jsonMode: boolean;
  openAiTools?: OpenAiToolSpec[];
  extraBody?: Record<string, unknown>;
  signal: AbortSignal;
}): Promise<{
  ok: boolean;
  status: number;
  text: string;
  truncated?: boolean;
  openAiToolCalls?: OpenAiToolCallPayload[];
  geminiParts?: GeminiPartPayload[];
  usage?: ReturnType<typeof readProviderUsage>;
  retryAfter?: string | null;
}> {
  const messages = [
    ...(params.systemPrompt ? [{ role: 'system', content: params.systemPrompt }] : []),
    { role: 'user', content: params.prompt },
  ];
  const hasTools = Boolean(params.openAiTools && params.openAiTools.length > 0);
  const res = await fetch(params.url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${params.apiKey}`,
    },
    body: JSON.stringify({
      model: params.spec.model,
      messages,
      temperature: params.temperature,
      top_p: params.topP,
      max_tokens: Math.min(params.maxTokens, params.spec.maxOutputTokens),
      ...(hasTools ? { tools: params.openAiTools, tool_choice: 'auto' } : {}),
      ...(params.jsonMode && params.spec.supportsJsonMode
        ? { response_format: { type: 'json_object' } }
        : {}),
      ...(params.extraBody ?? {}),
    }),
    signal: params.signal,
  });
  if (!res.ok) {
    void res.body?.cancel().catch(() => {});
    return { ok: false, status: res.status, text: '', retryAfter: res.headers.get('retry-after') };
  }
  const data = (await res.json().catch(() => null)) as {
    choices?: Array<{
      message?: { content?: string; tool_calls?: OpenAiToolCallPayload[] };
      finish_reason?: string | null;
    }>;
    usage?: unknown;
  } | null;
  const text = data?.choices?.[0]?.message?.content?.trim() ?? '';
  const openAiToolCalls = data?.choices?.[0]?.message?.tool_calls;
  const hasToolCalls = Array.isArray(openAiToolCalls) && openAiToolCalls.length > 0;
  const truncated = data?.choices?.[0]?.finish_reason === 'length';
  return {
    ok: Boolean(text || hasToolCalls),
    status: text || hasToolCalls ? 200 : 502,
    text,
    truncated,
    ...(hasToolCalls ? { openAiToolCalls } : {}),
    usage: readProviderUsage(data?.usage, COMPLETION_USAGE_FIELDS),
  };
}

async function callGemini(params: {
  apiKey: string;
  spec: GatewayModelSpec;
  prompt: string;
  systemPrompt?: string;
  temperature: number;
  topP: number;
  maxTokens: number;
  jsonMode: boolean;
  geminiDeclarations?: GeminiFunctionDeclaration[];
  signal: AbortSignal;
}): Promise<{
  ok: boolean;
  status: number;
  text: string;
  truncated?: boolean;
  openAiToolCalls?: OpenAiToolCallPayload[];
  geminiParts?: GeminiPartPayload[];
  usage?: ReturnType<typeof readProviderUsage>;
  retryAfter?: string | null;
}> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(params.spec.model)}:generateContent`;
  const hasDecls = Boolean(params.geminiDeclarations && params.geminiDeclarations.length > 0);
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': params.apiKey,
    },
    body: JSON.stringify({
      ...(params.systemPrompt
        ? { systemInstruction: { parts: [{ text: params.systemPrompt }] } }
        : {}),
      contents: [{ role: 'user', parts: [{ text: params.prompt }] }],
      ...(hasDecls ? { tools: [{ functionDeclarations: params.geminiDeclarations }] } : {}),
      generationConfig: {
        temperature: params.temperature,
        topP: params.topP,
        maxOutputTokens: Math.min(params.maxTokens, params.spec.maxOutputTokens),
        ...(params.jsonMode ? { responseMimeType: 'application/json' } : {}),
      },
    }),
    signal: params.signal,
  });
  if (!res.ok) {
    void res.body?.cancel().catch(() => {});
    return { ok: false, status: res.status, text: '', retryAfter: res.headers.get('retry-after') };
  }
  const data = (await res.json().catch(() => null)) as {
    candidates?: Array<{ content?: { parts?: GeminiPartPayload[] } }>;
    usageMetadata?: unknown;
  } | null;
  const geminiParts = data?.candidates?.[0]?.content?.parts;
  const hasFunctionCall = Boolean(geminiParts?.some((p) => p.functionCall?.name));
  const text = extractGeminiText(data).trim();
  return {
    ok: Boolean(text || hasFunctionCall),
    status: text || hasFunctionCall ? 200 : 502,
    text,
    ...(hasFunctionCall && geminiParts ? { geminiParts } : {}),
    usage: readProviderUsage(data?.usageMetadata, GEMINI_USAGE_FIELDS),
  };
}

async function callCloudflareText(params: {
  accountId: string;
  apiToken: string;
  spec: GatewayModelSpec;
  prompt: string;
  systemPrompt?: string;
  temperature: number;
  topP: number;
  maxTokens: number;
  signal: AbortSignal;
}): Promise<{
  ok: boolean;
  status: number;
  text: string;
  truncated?: boolean;
  openAiToolCalls?: OpenAiToolCallPayload[];
  geminiParts?: GeminiPartPayload[];
  usage?: ReturnType<typeof readProviderUsage>;
  retryAfter?: string | null;
}> {
  const url = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(params.accountId)}/ai/run/${params.spec.model}`;
  const messages = [
    ...(params.systemPrompt ? [{ role: 'system', content: params.systemPrompt }] : []),
    { role: 'user', content: params.prompt },
  ];
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${params.apiToken}`,
    },
    body: JSON.stringify({
      messages,
      temperature: params.temperature,
      top_p: params.topP,
      max_tokens: Math.min(params.maxTokens, params.spec.maxOutputTokens),
    }),
    signal: params.signal,
  });
  if (!res.ok) {
    void res.body?.cancel().catch(() => {});
    return { ok: false, status: res.status, text: '', retryAfter: res.headers.get('retry-after') };
  }
  const data = (await res.json().catch(() => null)) as {
    result?: { response?: string };
  } | null;
  const text = data?.result?.response?.trim() ?? '';
  if (!text) return { ok: false, status: 502, text: '' };
  const promptTokens = estimateRoughTokens(`${params.systemPrompt ?? ''}\n${params.prompt}`);
  const completionTokens = estimateRoughTokens(text);
  return {
    ok: true,
    status: 200,
    text,
    usage: {
      promptTokens,
      completionTokens,
      totalTokens: promptTokens + completionTokens,
    },
  };
}

/**
 * Executes a bounded, strictly free-only LLM chat call with automatic fallback
 * across healthy free-tier providers and zero risk of billed inference.
 */
export async function executeGatewayChat(req: GatewayChatRequest): Promise<GatewayChatResponse> {
  const requestId = req.requestId || 'gateway';
  const temperature = Math.min(1.5, Math.max(0, req.temperature ?? 0.4));
  const topP = Math.min(1, Math.max(0.05, req.topP ?? 0.95));
  const maxTokens = Math.min(4_096, Math.max(64, Math.floor(req.maxTokens ?? 1_024)));
  const jsonMode = Boolean(req.jsonMode);

  // Central Shield egress guard — protects prompt & systemPrompt across ALL callers
  const promptGuard = protectOutboundPrompt(req.prompt, {
    destinationId: 'gateway',
    blockHighRiskSecrets: false,
  });
  const sysGuard = req.systemPrompt
    ? protectOutboundPrompt(req.systemPrompt, {
        destinationId: 'gateway',
        blockHighRiskSecrets: false,
      })
    : { allowed: true, sanitizedText: undefined as string | undefined };
  if (!promptGuard.allowed || !sysGuard.allowed) {
    return {
      ok: false,
      text: '',
      modelId: 'none',
      provider: 'shield',
      latencyMs: 0,
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
      shadowCostUsd: 0,
      actualCostUsd: resolveActualCostUsd(),
      currency: 'USD',
      status: 400,
      error: 'Request blocked by privacy egress policy before external dispatch.',
    };
  }
  const safePrompt = promptGuard.sanitizedText;
  const safeSystemPrompt = sysGuard.sanitizedText;

  const candidates = await selectGatewayCandidates({
    preferredModelId: req.preferredModelId,
    tier: req.tier,
    isConfidential: req.isConfidential,
    requireJsonMode: jsonMode,
  });

  if (candidates.length === 0) {
    return {
      ok: false,
      text: '',
      modelId: 'none',
      provider: 'none',
      latencyMs: 0,
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
      shadowCostUsd: 0,
      actualCostUsd: resolveActualCostUsd(),
      currency: 'USD',
      status: 503,
      error: req.isConfidential
        ? 'No zero-training free provider is currently available for confidential prompts.'
        : 'No free-tier AI provider is currently available.',
    };
  }

  for (const spec of candidates) {
    if (req.signal?.aborted) break;
    const budget = await reserveModelCall(spec.provider, spec.model, {
      signal: req.signal,
      estimatedTokens:
        Math.ceil((req.prompt.length + (req.systemPrompt?.length ?? 0)) / 4) + maxTokens,
      isConfidential: req.isConfidential,
    });
    if (!budget.ok) continue;

    const started = Date.now();
    const attemptSignal = req.signal
      ? AbortSignal.any([req.signal, AbortSignal.timeout(22_000)])
      : AbortSignal.timeout(22_000);

    try {
      const outcome =
        spec.provider === 'groq'
          ? await callOpenAiCompatible({
              url: 'https://api.groq.com/openai/v1/chat/completions',
              apiKey: process.env.GROQ_API_KEY?.trim() || '',
              spec,
              prompt: safePrompt,
              systemPrompt: safeSystemPrompt,
              temperature,
              topP,
              maxTokens,
              jsonMode,
              openAiTools: req.openAiTools,
              signal: attemptSignal,
            })
          : spec.provider === 'openrouter'
            ? await callOpenAiCompatible({
                url: 'https://openrouter.ai/api/v1/chat/completions',
                apiKey: process.env.OPENROUTER_API_KEY?.trim() || '',
                spec,
                prompt: safePrompt,
                systemPrompt: safeSystemPrompt,
                temperature,
                topP,
                maxTokens,
                jsonMode,
                openAiTools: req.openAiTools,
                extraBody: { provider: { data_collection: 'deny' } },
                signal: attemptSignal,
              })
            : spec.provider === 'gemini'
              ? await callGemini({
                  apiKey: process.env.GEMINI_API_KEY?.trim() || '',
                  spec,
                  prompt: safePrompt,
                  systemPrompt: safeSystemPrompt,
                  temperature,
                  topP,
                  maxTokens,
                  jsonMode,
                  geminiDeclarations: req.geminiDeclarations,
                  signal: attemptSignal,
                })
              : await callCloudflareText({
                  accountId: process.env.CLOUDFLARE_ACCOUNT_ID?.trim() || '',
                  apiToken:
                    process.env.CLOUDFLARE_AI_API_TOKEN?.trim() ||
                    process.env.CLOUDFLARE_API_TOKEN?.trim() ||
                    '',
                  spec,
                  prompt: safePrompt,
                  systemPrompt: safeSystemPrompt,
                  temperature,
                  topP,
                  maxTokens,
                  signal: attemptSignal,
                });

      const latencyMs = Date.now() - started;
      recordGatewayLatencySample(latencyMs);
      const promptTokens = outcome.usage?.promptTokens ?? 0;
      const completionTokens = outcome.usage?.completionTokens ?? 0;
      const totalTokens = outcome.usage?.totalTokens ?? promptTokens + completionTokens;
      if (totalTokens > 0) {
        await recordProviderTokens(spec.provider, totalTokens, spec.model).catch(() => {});
      }

      logAiTelemetry({
        requestId,
        route: '/api/gateway/chat',
        provider: spec.provider,
        model: spec.model,
        latencyMs,
        ok: outcome.ok,
        fallbackReason: outcome.ok
          ? outcome.truncated
            ? 'truncated'
            : undefined
          : `http_${outcome.status}`,
        usage: outcome.usage,
      });

      if (outcome.ok) {
        const finalText = outcome.truncated
          ? `${outcome.text}\n\n[Note: Output reached the token limit and may be incomplete.]`
          : outcome.text;
        return {
          ok: true,
          text: finalText,
          modelId: spec.id,
          provider: spec.provider,
          latencyMs,
          promptTokens,
          completionTokens,
          totalTokens,
          shadowCostUsd: estimateShadowCostUsd(spec, promptTokens, completionTokens),
          actualCostUsd: resolveActualCostUsd(),
          currency: 'USD',
          ...(outcome.openAiToolCalls ? { openAiToolCalls: outcome.openAiToolCalls } : {}),
          ...(outcome.geminiParts ? { geminiParts: outcome.geminiParts } : {}),
          status: 200,
        };
      }

      if (outcome.status === 429 || outcome.status === 503) {
        const secs = parseRetryAfterSeconds(outcome.retryAfter ?? null, 45);
        await tripModelCooldown(spec.provider, spec.model, secs, `http_${outcome.status}`).catch(
          () => {}
        );
      }
    } catch {
      logAiTelemetry({
        requestId,
        route: '/api/gateway/chat',
        provider: spec.provider,
        model: spec.model,
        latencyMs: Date.now() - started,
        ok: false,
        fallbackReason: 'network_or_timeout',
      });
    }
  }

  return {
    ok: false,
    text: '',
    modelId: 'none',
    provider: 'none',
    latencyMs: 0,
    promptTokens: 0,
    completionTokens: 0,
    totalTokens: 0,
    shadowCostUsd: 0,
    actualCostUsd: resolveActualCostUsd(),
    currency: 'USD',
    status: 503,
    error: 'All eligible free-tier providers are temporarily unavailable or at capacity.',
  };
}
