import crypto from 'node:crypto';
import { NextResponse } from 'next/server';

const DEFAULT_ALLOWED_ORIGINS = [
  'https://astrasai.in',
  'https://www.astrasai.in',
  'http://localhost:3000',
  'http://127.0.0.1:3000',
];

function addVercelHost(allowed: Set<string>, rawHost: string | undefined): void {
  const host = rawHost?.trim();
  if (!host) return;
  allowed.add(`https://${host.replace(/^https?:\/\//i, '').replace(/\/+$/, '')}`);
}

function buildAllowedOrigins(): Set<string> {
  const allowed = new Set(DEFAULT_ALLOWED_ORIGINS);
  addVercelHost(allowed, process.env.VERCEL_URL);
  addVercelHost(allowed, process.env.VERCEL_BRANCH_URL);
  addVercelHost(allowed, process.env.VERCEL_PROJECT_PRODUCTION_URL);
  const extra = process.env.ALLOWED_EXTRA_ORIGINS?.trim() || '';
  for (const item of extra.split(',')) {
    const trimmed = item.trim().replace(/\/+$/, '');
    if (trimmed) allowed.add(trimmed);
  }
  return allowed;
}

export function getRequestId(req: Request): string {
  const incoming = req.headers.get('x-request-id')?.trim();
  if (incoming && /^[a-zA-Z0-9._-]{8,64}$/.test(incoming)) return incoming;
  return crypto.randomUUID();
}

export function getClientIp(req: Request): string {
  const vercelIp = req.headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim();
  if (vercelIp) return vercelIp.slice(0, 64);

  const realIp = req.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp.slice(0, 64);

  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) {
    const parts = forwarded
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length > 0) return parts[parts.length - 1].slice(0, 64);
  }
  return 'unknown';
}

export function isAllowedOrigin(req: Request): boolean {
  const origin = req.headers.get('origin');
  if (!origin) {
    const fetchSite = req.headers.get('sec-fetch-site');
    return fetchSite === null || fetchSite === 'same-origin';
  }
  const normalized = origin.trim().replace(/\/+$/, '');
  return buildAllowedOrigins().has(normalized);
}

export function checkBodySize(req: Request, maxBytes: number): boolean {
  const contentLength = Number(req.headers.get('content-length') || 0);
  return Number.isNaN(contentLength) || contentLength <= maxBytes;
}

export async function readJsonWithLimit(
  req: Request,
  maxBytes: number
): Promise<{ ok: true; data: unknown } | { ok: false; reason: 'too_large' | 'invalid_json' }> {
  if (!checkBodySize(req, maxBytes)) {
    return { ok: false, reason: 'too_large' };
  }
  if (!req.body) {
    return { ok: false, reason: 'invalid_json' };
  }

  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => {});
      return { ok: false, reason: 'too_large' };
    }
    chunks.push(value);
  }

  if (total === 0) return { ok: false, reason: 'invalid_json' };
  try {
    const merged = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      merged.set(chunk, offset);
      offset += chunk.byteLength;
    }
    const text = new TextDecoder().decode(merged);
    return { ok: true, data: JSON.parse(text) as unknown };
  } catch {
    return { ok: false, reason: 'invalid_json' };
  }
}

export function forbiddenOriginResponse(
  message = 'Request origin is not permitted.'
): NextResponse {
  return NextResponse.json({ error: message }, { status: 403 });
}

export function payloadTooLargeResponse(message = 'Request payload is too large.'): NextResponse {
  return NextResponse.json({ error: message }, { status: 413 });
}

export function rateLimitedResponse(message: string, retryAfter: number): NextResponse {
  return NextResponse.json(
    { error: message, retryAfter },
    { status: 429, headers: { 'Retry-After': String(retryAfter) } }
  );
}
