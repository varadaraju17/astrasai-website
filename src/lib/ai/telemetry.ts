import type { TokenUsage } from '@/types';

export interface AiTelemetryEvent {
  requestId: string;
  route: string;
  provider: string;
  model: string;
  latencyMs: number;
  ok: boolean;
  fallbackReason?: string;
  usage?: TokenUsage;
}

export function readProviderUsage(
  source: unknown,
  fields: readonly [string, string, string]
): TokenUsage | undefined {
  if (!source || typeof source !== 'object') return undefined;
  const result: TokenUsage = {};
  const keys = ['promptTokens', 'completionTokens', 'totalTokens'] as const;
  for (let index = 0; index < keys.length; index++) {
    const count = (source as Record<string, unknown>)[fields[index]];
    if (typeof count === 'number' && Number.isSafeInteger(count) && count >= 0)
      result[keys[index]] = count;
  }
  return Object.keys(result).length ? result : undefined;
}

export const GEMINI_USAGE_FIELDS = [
  'promptTokenCount',
  'candidatesTokenCount',
  'totalTokenCount',
] as const;
export const COMPLETION_USAGE_FIELDS = [
  'prompt_tokens',
  'completion_tokens',
  'total_tokens',
] as const;

export function isPreDispatchFailure(error: unknown): boolean {
  const cause = error instanceof Error ? error.cause : null;
  const code = cause && typeof cause === 'object' && 'code' in cause ? cause.code : null;
  return (
    typeof code === 'string' &&
    ['ENOTFOUND', 'EAI_AGAIN', 'ECONNREFUSED', 'UND_ERR_CONNECT_TIMEOUT'].includes(code)
  );
}

/**
 * Emits structured, PII-free AI call telemetry (never logs prompts, emails, or keys).
 */
export function logAiTelemetry(event: AiTelemetryEvent): void {
  if (process.env.NODE_ENV === 'test') return;
  console.info(
    JSON.stringify({
      type: 'ai_telemetry',
      ts: new Date().toISOString(),
      ...event,
    })
  );
}
