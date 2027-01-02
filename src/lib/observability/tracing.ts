/**
 * Lightweight zero-dependency OpenTelemetry-compatible tracing helpers.
 * Supports W3C `traceparent` propagation, bounded in-memory span storage,
 * strict PII/secret attribute redaction, and OTLP-shaped JSON export.
 */

export interface TraceContext {
  version: '00';
  traceId: string; // 32 lowercase hex chars
  spanId: string; // 16 lowercase hex chars
  traceFlags: string; // 2 lowercase hex chars (e.g. '01')
}

export type SpanAttributeValue = string | number | boolean;

export interface SpanEvent {
  name: string;
  timeUnixNano: string;
  attributes?: Record<string, SpanAttributeValue>;
}

export interface TraceSpanRecord {
  traceId: string;
  spanId: string;
  parentSpanId?: string;
  name: string;
  kind: 'INTERNAL' | 'SERVER' | 'CLIENT';
  status: 'UNSET' | 'OK' | 'ERROR';
  errorMessage?: string;
  startTimeMs: number;
  endTimeMs: number;
  durationMs: number;
  attributes: Record<string, SpanAttributeValue>;
  events: SpanEvent[];
}

export interface ActiveSpan {
  traceId: string;
  spanId: string;
  traceparent: string;
  addEvent: (name: string, attributes?: Record<string, SpanAttributeValue>) => void;
  setAttribute: (key: string, value: SpanAttributeValue) => void;
  end: (status?: 'OK' | 'ERROR', errorMessage?: string) => TraceSpanRecord;
}

const TRACEPARENT_RE = /^00-([0-9a-f]{32})-([0-9a-f]{16})-([0-9a-f]{2})$/i;
const SENSITIVE_ATTR_RE =
  /(?:key|secret|token|password|passwd|auth|cookie|email|phone|prompt|content|body|message|credential)/i;
const SAFE_NUMERIC_METRIC_RE =
  /^(?:promptTokens|completionTokens|totalTokens|inputTokens|outputTokens|llm\.token_count\.(?:prompt|completion|total))$/;

const MAX_RECENT_SPANS = 200;
const recentSpans: TraceSpanRecord[] = [];

function randomHex(byteLength: number): string {
  const bytes = new Uint8Array(byteLength);
  if (typeof globalThis.crypto?.getRandomValues !== 'function') {
    throw new Error('Cryptographically secure random generator is unavailable.');
  }
  globalThis.crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

function redactAttributes(
  input?: Record<string, SpanAttributeValue>
): Record<string, SpanAttributeValue> {
  if (!input) return {};
  const clean: Record<string, SpanAttributeValue> = {};
  for (const [k, v] of Object.entries(input)) {
    if (SAFE_NUMERIC_METRIC_RE.test(k) && typeof v === 'number' && Number.isFinite(v)) {
      clean[k] = v;
    } else if (SENSITIVE_ATTR_RE.test(k)) {
      clean[k] = '[REDACTED]';
    } else if (typeof v === 'string' && v.length > 160) {
      clean[k] = `${v.slice(0, 157)}...`;
    } else {
      clean[k] = v;
    }
  }
  return clean;
}

function recordSpan(span: TraceSpanRecord): void {
  recentSpans.push(span);
  if (recentSpans.length > MAX_RECENT_SPANS) {
    recentSpans.splice(0, recentSpans.length - MAX_RECENT_SPANS);
  }
}

export function parseTraceparent(header: string | null | undefined): TraceContext | null {
  if (!header) return null;
  const match = TRACEPARENT_RE.exec(header.trim());
  if (!match) return null;
  const traceId = match[1].toLowerCase();
  const spanId = match[2].toLowerCase();
  if (/^0+$/.test(traceId) || /^0+$/.test(spanId)) return null;
  return {
    version: '00',
    traceId,
    spanId,
    traceFlags: match[3].toLowerCase(),
  };
}

export function formatTraceparent(ctx: TraceContext): string {
  return `00-${ctx.traceId}-${ctx.spanId}-${ctx.traceFlags}`;
}

export function createTraceparent(parent?: TraceContext | null): TraceContext {
  return {
    version: '00',
    traceId: parent?.traceId ?? randomHex(16),
    spanId: randomHex(8),
    traceFlags: parent?.traceFlags ?? '01',
  };
}

export function startSpan(
  name: string,
  options?: {
    parent?: TraceContext | string | null;
    kind?: TraceSpanRecord['kind'];
    attributes?: Record<string, SpanAttributeValue>;
  }
): ActiveSpan {
  const parentCtx =
    typeof options?.parent === 'string'
      ? parseTraceparent(options.parent)
      : (options?.parent ?? null);
  const ctx = createTraceparent(parentCtx);
  const startTimeMs = Date.now();
  const attributes = redactAttributes(options?.attributes);
  const events: SpanEvent[] = [];
  let endedRecord: TraceSpanRecord | null = null;

  return {
    traceId: ctx.traceId,
    spanId: ctx.spanId,
    traceparent: formatTraceparent(ctx),
    addEvent(eventName, eventAttrs) {
      if (endedRecord) return;
      if (events.length >= 20) return;
      events.push({
        name: eventName.slice(0, 80),
        timeUnixNano: `${Date.now()}000000`,
        ...(eventAttrs ? { attributes: redactAttributes(eventAttrs) } : {}),
      });
    },
    setAttribute(key, value) {
      if (endedRecord) return;
      Object.assign(attributes, redactAttributes({ [key]: value }));
    },
    end(status = 'OK', errorMessage) {
      if (endedRecord) return endedRecord;
      const endTimeMs = Date.now();
      endedRecord = {
        traceId: ctx.traceId,
        spanId: ctx.spanId,
        ...(parentCtx ? { parentSpanId: parentCtx.spanId } : {}),
        name: name.slice(0, 120),
        kind: options?.kind ?? 'INTERNAL',
        status,
        ...(errorMessage ? { errorMessage: errorMessage.slice(0, 200) } : {}),
        startTimeMs,
        endTimeMs,
        durationMs: Math.max(0, endTimeMs - startTimeMs),
        attributes,
        events,
      };
      recordSpan(endedRecord);
      return endedRecord;
    },
  };
}

export async function withSpan<T>(
  name: string,
  fn: (span: ActiveSpan) => Promise<T>,
  options?: {
    parent?: TraceContext | string | null;
    kind?: TraceSpanRecord['kind'];
    attributes?: Record<string, SpanAttributeValue>;
  }
): Promise<T> {
  const span = startSpan(name, options);
  try {
    const result = await fn(span);
    span.end('OK');
    return result;
  } catch (err) {
    span.end('ERROR', err instanceof Error ? err.message : String(err));
    throw err;
  }
}

export function getRecentSpans(limit = 50): TraceSpanRecord[] {
  const n = Math.max(1, Math.min(limit, MAX_RECENT_SPANS));
  return recentSpans.slice(-n);
}

export function clearSpans(): void {
  recentSpans.length = 0;
}

/**
 * Exports recent spans in an OTLP/HTTP JSON-compatible resourceSpans envelope.
 */
export function exportOtlpSpans(serviceName = 'astrasai-web', limit = 50) {
  const spans = getRecentSpans(limit).map((s) => ({
    traceId: s.traceId,
    spanId: s.spanId,
    ...(s.parentSpanId ? { parentSpanId: s.parentSpanId } : {}),
    name: s.name,
    kind: s.kind === 'SERVER' ? 2 : s.kind === 'CLIENT' ? 3 : 1,
    startTimeUnixNano: `${s.startTimeMs}000000`,
    endTimeUnixNano: `${s.endTimeMs}000000`,
    attributes: Object.entries(s.attributes).map(([key, value]) => ({
      key,
      value:
        typeof value === 'boolean'
          ? { boolValue: value }
          : typeof value === 'number'
            ? { doubleValue: value }
            : { stringValue: value },
    })),
    events: s.events,
    status: { code: s.status === 'ERROR' ? 2 : s.status === 'OK' ? 1 : 0 },
  }));

  return {
    resourceSpans: [
      {
        resource: {
          attributes: [{ key: 'service.name', value: { stringValue: serviceName } }],
        },
        scopeSpans: [
          {
            scope: { name: 'astrasai.tracing', version: '1.0.0' },
            spans,
          },
        ],
      },
    ],
  };
}

function parseOtlpHeaders(raw: string | undefined): Record<string, string> {
  const headers: Record<string, string> = {};
  if (!raw?.trim()) return headers;
  for (const pair of raw.split(',')) {
    const idx = pair.indexOf('=');
    if (idx <= 0) continue;
    const key = pair.slice(0, idx).trim();
    const val = pair.slice(idx + 1).trim();
    if (key && val) headers[key] = val;
  }
  return headers;
}

/**
 * Optionally pushes buffered spans to an OTLP/HTTP collector when
 * OTEL_EXPORTER_OTLP_ENDPOINT is configured (e.g. Grafana Cloud / Axiom free tier).
 * Strictly bounded by a 2.5s timeout and never throws or blocks request paths.
 */
export async function flushSpansToOtlp(options?: {
  serviceName?: string;
  limit?: number;
  env?: Record<string, string | undefined>;
  fetchImpl?: typeof fetch;
}): Promise<{ exported: boolean; count: number; status?: number; reason?: string }> {
  const env = options?.env ?? process.env;
  const endpoint = env.OTEL_EXPORTER_OTLP_ENDPOINT?.trim().replace(/\/+$/, '');
  if (!endpoint || !/^https:\/\//i.test(endpoint)) {
    return { exported: false, count: 0, reason: 'unconfigured' };
  }

  const limit = options?.limit ?? 50;
  const snapshot = getRecentSpans(limit);
  if (snapshot.length === 0) {
    return { exported: false, count: 0, reason: 'empty' };
  }

  const target = endpoint.endsWith('/v1/traces') ? endpoint : `${endpoint}/v1/traces`;
  const payload = exportOtlpSpans(options?.serviceName ?? 'astrasai-web', limit);
  const fetchFn = options?.fetchImpl ?? fetch;

  try {
    const res = await fetchFn(target, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...parseOtlpHeaders(env.OTEL_EXPORTER_OTLP_HEADERS),
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(2500),
    });
    if (!res.ok) {
      return { exported: false, count: snapshot.length, status: res.status, reason: 'http_error' };
    }
    return { exported: true, count: snapshot.length, status: res.status };
  } catch {
    return { exported: false, count: snapshot.length, reason: 'network_error' };
  }
}
