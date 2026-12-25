export interface StructuredLogFields {
  event: string;
  requestId: string;
  status?: 'ok' | 'error' | 'skipped' | 'degraded';
  latencyMs?: number;
  meta?: Record<string, string | number | boolean>;
}

/**
 * Emits single-line structured JSON logs safe for Vercel Log Drains / observability.
 * Deliberately excludes raw prompts, documents, phone numbers, and secrets.
 */
export function logEvent(fields: StructuredLogFields): void {
  const payload = {
    ts: new Date().toISOString(),
    service: 'astrasai-web',
    event: fields.event,
    requestId: fields.requestId,
    ...(fields.status ? { status: fields.status } : {}),
    ...(typeof fields.latencyMs === 'number' ? { latencyMs: fields.latencyMs } : {}),
    ...(fields.meta ? fields.meta : {}),
  };
  if (fields.status === 'error') {
    console.error(JSON.stringify(payload));
  } else {
    console.info(JSON.stringify(payload));
  }
}
