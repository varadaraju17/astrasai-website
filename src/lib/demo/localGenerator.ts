import type { DemoInput, ReferenceSummary, TokenUsage } from '@/types';
import { logAiTelemetry } from '@/lib/ai/telemetry';
import { buildUserPrompt } from '@/lib/demo/prompt';
import { GEMINI_FREE_MODELS, callGemini, callOpenRouter } from '@/lib/demo/providers';
import { fetchReferenceSummary } from '@/lib/demo/referenceExtractor';
import {
  isModelOnCooldown,
  recordProviderTokens,
  reserveProviderCall,
  tripModelCooldown,
} from '@/lib/security/providerBudget';

export interface LocalGenerationResult {
  html: string | null;
  provider: string;
  usage?: TokenUsage;
  unconfirmed?: boolean;
  referenceStatus?: 'used' | 'unavailable';
  referenceNote?: string;
}

export async function generateDemoLocally(params: {
  input: DemoInput;
  referenceUrl: URL | null;
  hasGemini: boolean;
  geminiKey: string;
  hasOpenRouter: boolean;
  openRouterKey: string;
  requestId: string;
  signal: AbortSignal;
  deadlineAt: number;
  beforeAttempt: () => Promise<void>;
}): Promise<LocalGenerationResult> {
  let referenceSummary: ReferenceSummary | null = null;
  let referenceStatus: 'used' | 'unavailable' | undefined;
  let referenceNote: string | undefined;

  if (params.referenceUrl) {
    const referenceDeadline = AbortSignal.any([params.signal, AbortSignal.timeout(8000)]);
    const refResult = await fetchReferenceSummary(params.referenceUrl, referenceDeadline).catch(
      (): { summary: null; note: string } => ({
        summary: null,
        note: 'Could not reach the reference website in time. Generated from your brief instead.',
      })
    );
    if (refResult.summary) {
      referenceSummary = refResult.summary;
      referenceStatus = 'used';
      referenceNote = `Referenced public content from ${refResult.summary.url}`;
    } else {
      referenceStatus = 'unavailable';
      referenceNote = refResult.note;
    }
  }

  params.signal.throwIfAborted();
  const userPrompt = buildUserPrompt(params.input, referenceSummary);
  let remaining = (params.hasGemini ? GEMINI_FREE_MODELS.length : 0) + Number(params.hasOpenRouter);
  const budget = () =>
    Math.max(
      1,
      Math.min(18_000, Math.floor((params.deadlineAt - Date.now()) / Math.max(1, remaining--)))
    );

  if (params.hasGemini) {
    for (const model of GEMINI_FREE_MODELS) {
      params.signal.throwIfAborted();
      const cooling = await isModelOnCooldown('gemini', model).catch(() => false);
      if (cooling) {
        remaining = Math.max(1, remaining - 1);
        logAiTelemetry({
          requestId: params.requestId,
          route: '/api/generate-demo',
          provider: 'gemini',
          model,
          latencyMs: 0,
          ok: false,
          fallbackReason: 'model_cooldown',
        });
        continue;
      }

      await params.beforeAttempt();
      const start = Date.now();
      const geminiBudget = await reserveProviderCall('gemini', params.signal, 1, { model });
      if (!geminiBudget.ok) {
        logAiTelemetry({
          requestId: params.requestId,
          route: '/api/generate-demo',
          provider: 'gemini',
          model,
          latencyMs: Date.now() - start,
          ok: false,
          fallbackReason: geminiBudget.reason ?? 'provider_budget_exhausted',
        });
        if (
          geminiBudget.reason === 'paid_blocked' ||
          geminiBudget.reason === 'confidential_blocked'
        ) {
          continue;
        }
        break;
      }
      const result = await callGemini(params.geminiKey, model, userPrompt, params.signal, budget());
      if (result.usage?.totalTokens && result.usage.totalTokens > 0) {
        await recordProviderTokens('gemini', result.usage.totalTokens, model).catch(() => {});
      }
      if (result.cooldownSeconds) {
        void tripModelCooldown(
          'gemini',
          model,
          result.cooldownSeconds,
          result.failure ?? 'retryable_error'
        ).catch(() => {});
      }
      logAiTelemetry({
        requestId: params.requestId,
        route: '/api/generate-demo',
        provider: 'gemini',
        model,
        latencyMs: Date.now() - start,
        ok: Boolean(result.html),
        fallbackReason: result.html ? undefined : (result.failure ?? 'empty_or_invalid'),
        usage: result.usage,
      });
      if (result.html) {
        return {
          html: result.html,
          provider: model,
          usage: result.usage,
          referenceStatus,
          referenceNote,
        };
      }
      if (result.unconfirmed) return { html: null, provider: model, unconfirmed: true };
    }
  }

  if (params.hasOpenRouter) {
    const cooling = await isModelOnCooldown('openrouter', 'openrouter/free').catch(() => false);
    if (cooling) {
      logAiTelemetry({
        requestId: params.requestId,
        route: '/api/generate-demo',
        provider: 'openrouter',
        model: 'openrouter/free',
        latencyMs: 0,
        ok: false,
        fallbackReason: 'model_cooldown',
      });
      return { html: null, provider: 'none', referenceStatus, referenceNote };
    }

    await params.beforeAttempt();
    const start = Date.now();
    const openRouterBudget = await reserveProviderCall('openrouter', params.signal, 1, {
      model: 'openrouter/free',
    });
    if (!openRouterBudget.ok) {
      logAiTelemetry({
        requestId: params.requestId,
        route: '/api/generate-demo',
        provider: 'openrouter',
        model: 'openrouter/free',
        latencyMs: Date.now() - start,
        ok: false,
        fallbackReason: openRouterBudget.reason ?? 'provider_budget_exhausted',
      });
      return { html: null, provider: 'none', referenceStatus, referenceNote };
    }
    const result = await callOpenRouter(params.openRouterKey, userPrompt, params.signal, budget());
    if (result.usage?.totalTokens && result.usage.totalTokens > 0) {
      await recordProviderTokens('openrouter', result.usage.totalTokens, 'openrouter/free').catch(
        () => {}
      );
    }
    if (result.cooldownSeconds) {
      void tripModelCooldown(
        'openrouter',
        'openrouter/free',
        result.cooldownSeconds,
        result.failure ?? 'retryable_error'
      ).catch(() => {});
    }
    logAiTelemetry({
      requestId: params.requestId,
      route: '/api/generate-demo',
      provider: 'openrouter',
      model: 'openrouter/free',
      latencyMs: Date.now() - start,
      ok: Boolean(result.html),
      fallbackReason: result.html ? undefined : (result.failure ?? 'empty_or_invalid'),
      usage: result.usage,
    });
    if (result.html) {
      return {
        html: result.html,
        provider: 'openrouter/free',
        usage: result.usage,
        referenceStatus,
        referenceNote,
      };
    }
    if (result.unconfirmed) return { html: null, provider: 'openrouter/free', unconfirmed: true };
  }

  return { html: null, provider: 'none', referenceStatus, referenceNote };
}
