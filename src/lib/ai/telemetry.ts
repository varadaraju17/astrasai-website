export interface AiTelemetryEvent {
  requestId: string;
  route: string;
  provider: string;
  model: string;
  latencyMs: number;
  ok: boolean;
  fallbackReason?: string;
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
