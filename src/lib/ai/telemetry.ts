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

const PRE_DISPATCH_CODES = new Set([
  'ENOTFOUND',
  'EAI_AGAIN',
  'ECONNREFUSED',
  'UND_ERR_CONNECT_TIMEOUT',
]);

const RETRYABLE_NETWORK_CODES = new Set([
  ...Array.from(PRE_DISPATCH_CODES),
  'ECONNRESET',
  'ETIMEDOUT',
  'EPIPE',
  'UND_ERR_SOCKET',
  'UND_ERR_HEADERS_TIMEOUT',
  'UND_ERR_BODY_TIMEOUT',
]);

const RETRYABLE_HTTP_STATUSES = new Set([408, 429, 500, 502, 503, 504]);

function getErrorCode(error: unknown): string | null {
  const cause = error instanceof Error ? error.cause : null;
  if (cause && typeof cause === 'object' && 'code' in cause && typeof cause.code === 'string') {
    return cause.code;
  }
  if (error && typeof error === 'object' && 'code' in error && typeof error.code === 'string') {
    return error.code;
  }
  return null;
}

export function isPreDispatchFailure(error: unknown): boolean {
  const code = getErrorCode(error);
  return typeof code === 'string' && PRE_DISPATCH_CODES.has(code);
}

/**
 * Classifies errors where failing over to the next healthy provider is safe.
 * AbortError is ONLY retryable when the caller's own signal has NOT aborted
 * (meaning an inner per-attempt timeout fired rather than the client cancelling).
 */
export function isRetryableProviderError(
  error: unknown,
  status?: number,
  callerSignal?: AbortSignal
): boolean {
  if (callerSignal?.aborted) return false;
  if (typeof status === 'number' && RETRYABLE_HTTP_STATUSES.has(status)) return true;

  const code = getErrorCode(error);
  if (code && RETRYABLE_NETWORK_CODES.has(code)) return true;

  if (error instanceof Error) {
    if (error.name === 'TimeoutError') return true;
    if (error.name === 'AbortError') return !callerSignal?.aborted;
    if (error.name === 'TypeError' && /fetch failed|network|reset/i.test(error.message)) {
      return code ? RETRYABLE_NETWORK_CODES.has(code) : false;
    }
  }
  return false;
}

/**
 * Parses an HTTP Retry-After header (delta-seconds or HTTP-date) into clamped seconds.
 */
export function parseRetryAfterSeconds(
  headerValue: string | null | undefined,
  fallbackSeconds: number
): number {
  const raw = headerValue?.trim();
  if (!raw) return fallbackSeconds;
  if (/^\d+$/.test(raw)) {
    const secs = Number(raw);
    if (Number.isFinite(secs) && secs > 0) return Math.min(3600, Math.ceil(secs));
  }
  const dateMs = Date.parse(raw);
  if (!Number.isNaN(dateMs)) {
    const diffSecs = Math.ceil((dateMs - Date.now()) / 1000);
    if (diffSecs > 0) return Math.min(3600, diffSecs);
  }
  return fallbackSeconds;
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
