import type { DemoInput, ReferenceSummary, TokenUsage } from '@/types';
import { logAiTelemetry } from '@/lib/ai/telemetry';
import { buildUserPrompt } from '@/lib/demo/prompt';
import { GEMINI_FREE_MODELS, callGemini, callOpenRouter } from '@/lib/demo/providers';
import { fetchReferenceSummary } from '@/lib/demo/referenceExtractor';

export interface LocalGenerationResult {
  html: string | null;
  provider: string;
  usage?: TokenUsage;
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

  if (params.hasGemini) {
    for (const model of GEMINI_FREE_MODELS) {
      params.signal.throwIfAborted();
      const start = Date.now();
      const result = await callGemini(params.geminiKey, model, userPrompt, params.signal);
      logAiTelemetry({
        requestId: params.requestId,
        route: '/api/generate-demo',
        provider: 'gemini',
        model,
        latencyMs: Date.now() - start,
        ok: Boolean(result.html),
        fallbackReason: result.html ? undefined : 'empty_or_invalid',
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
    }
  }

  if (params.hasOpenRouter) {
    const start = Date.now();
    const result = await callOpenRouter(params.openRouterKey, userPrompt, params.signal);
    logAiTelemetry({
      requestId: params.requestId,
      route: '/api/generate-demo',
      provider: 'openrouter',
      model: 'openrouter/free',
      latencyMs: Date.now() - start,
      ok: Boolean(result.html),
      fallbackReason: result.html ? undefined : 'empty_or_invalid',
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
  }

  return { html: null, provider: 'none', referenceStatus, referenceNote };
}
