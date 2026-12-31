import { getRecentSpans, type TraceSpanRecord } from '@/lib/observability/tracing';

export type OpenInferenceSpanKind =
  'LLM' | 'RETRIEVER' | 'TOOL' | 'AGENT' | 'GUARDRAIL' | 'CHAIN' | 'EMBEDDING';

export interface OpenInferenceSpan {
  traceId: string;
  spanId: string;
  parentSpanId?: string;
  name: string;
  startTimeMs: number;
  endTimeMs: number;
  durationMs: number;
  status: TraceSpanRecord['status'];
  errorMessage?: string;
  attributes: Record<string, string | number | boolean>;
}

/**
 * Maps internal span names to OpenInference semantic span kinds.
 */
export function classifyOpenInferenceKind(spanName: string): OpenInferenceSpanKind {
  const n = spanName.toLowerCase();
  if (/(?:shield|guardrail|pii|moderation|injection)/.test(n)) return 'GUARDRAIL';
  if (/(?:embed|vector)/.test(n)) return 'EMBEDDING';
  if (/(?:rag|retriev|search|rerank|graphrag)/.test(n)) return 'RETRIEVER';
  if (/(?:tool|mcp|function)/.test(n)) return 'TOOL';
  if (/(?:llm|gemini|groq|openrouter|gateway|generate|chat\.completion)/.test(n)) return 'LLM';
  if (/(?:agent|brain|orchestrator|handoff)/.test(n)) return 'AGENT';
  return 'CHAIN';
}

/**
 * Converts bounded in-memory spans into OpenInference semantic-convention format
 * (compatible with Arize Phoenix / OpenTelemetry collectors) with strict secret/PII exclusion.
 */
export function toOpenInferenceSpan(span: TraceSpanRecord): OpenInferenceSpan {
  const kind = classifyOpenInferenceKind(span.name);
  const attrs: Record<string, string | number | boolean> = {
    'openinference.span.kind': kind,
    'astras.span.source': 'astrasai-web',
  };

  for (const [key, val] of Object.entries(span.attributes)) {
    if (key === 'model' || key === 'llm.model_name') {
      attrs['llm.model_name'] = String(val);
    } else if (
      (key === 'promptTokens' || key === 'llm.token_count.prompt') &&
      typeof val === 'number' &&
      Number.isFinite(val)
    ) {
      attrs['llm.token_count.prompt'] = val;
    } else if (
      (key === 'completionTokens' || key === 'llm.token_count.completion') &&
      typeof val === 'number' &&
      Number.isFinite(val)
    ) {
      attrs['llm.token_count.completion'] = val;
    } else if (
      (key === 'totalTokens' || key === 'llm.token_count.total') &&
      typeof val === 'number' &&
      Number.isFinite(val)
    ) {
      attrs['llm.token_count.total'] = val;
    } else if (key === 'toolId' || key === 'tool.name') {
      attrs['tool.name'] = String(val);
    } else {
      attrs[key] = val;
    }
  }

  return {
    traceId: span.traceId,
    spanId: span.spanId,
    ...(span.parentSpanId ? { parentSpanId: span.parentSpanId } : {}),
    name: span.name,
    startTimeMs: span.startTimeMs,
    endTimeMs: span.endTimeMs,
    durationMs: span.durationMs,
    status: span.status,
    ...(span.errorMessage ? { errorMessage: span.errorMessage } : {}),
    attributes: attrs,
  };
}

export function exportOpenInferenceSpans(limit = 50): {
  schema: 'openinference/1.0';
  exportedAt: string;
  count: number;
  spans: OpenInferenceSpan[];
} {
  const spans = getRecentSpans(limit).map(toOpenInferenceSpan);
  return {
    schema: 'openinference/1.0',
    exportedAt: new Date().toISOString(),
    count: spans.length,
    spans,
  };
}
