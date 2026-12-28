import crypto from 'node:crypto';
import { isIP } from 'node:net';
import { NextResponse } from 'next/server';

const PROD_ALLOWED_ORIGINS = ['https://astrasai.in', 'https://www.astrasai.in'];
const DEV_ALLOWED_ORIGINS = ['http://localhost:3000', 'http://127.0.0.1:3000'];

function addVercelHost(allowed: Set<string>, rawHost: string | undefined): void {
  const host = rawHost?.trim();
  if (!host) return;
  allowed.add(`https://${host.replace(/^https?:\/\//i, '').replace(/\/+$/, '')}`);
}

function buildAllowedOrigins(): Set<string> {
  const allowed = new Set(
    process.env.NODE_ENV === 'production'
      ? PROD_ALLOWED_ORIGINS
      : [...PROD_ALLOWED_ORIGINS, ...DEV_ALLOWED_ORIGINS]
  );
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

function normalizeIpv6Prefix64(ip: string): string {
  // Handle IPv4-mapped IPv6 (e.g. ::ffff:1.2.3.4)
  if (ip.includes('.')) {
    const lastColon = ip.lastIndexOf(':');
    const v4Part = ip.slice(lastColon + 1);
    if (isIP(v4Part) === 4) {
      return v4Part;
    }
  }
  const halves = ip.toLowerCase().split('::');
  const left = halves[0] ? halves[0].split(':').filter(Boolean) : [];
  const right = halves.length === 2 && halves[1] ? halves[1].split(':').filter(Boolean) : [];
  const missing = Math.max(0, 8 - left.length - right.length);
  const full = [...left, ...Array<string>(missing).fill('0'), ...right].slice(0, 8);
  const prefix = full.slice(0, 4).map((group) => group.replace(/^0+(?=.)/, '') || '0');
  return `${prefix.join(':')}::/64`;
}

function normalizeCandidateIp(raw: string | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim().slice(0, 64);
  if (!trimmed) return null;
  const directFamily = isIP(trimmed);
  if (directFamily === 4) return trimmed;
  if (directFamily === 6) return normalizeIpv6Prefix64(trimmed);
  // Strip port on bracketed IPv6 ([::1]:3000) or IPv4 (1.2.3.4:3000)
  if (trimmed.startsWith('[')) {
    const close = trimmed.indexOf(']');
    if (close > 1) {
      const inner = trimmed.slice(1, close);
      const innerFamily = isIP(inner);
      if (innerFamily === 4) return inner;
      if (innerFamily === 6) return normalizeIpv6Prefix64(inner);
    }
  } else if (trimmed.includes(':') && trimmed.indexOf(':') === trimmed.lastIndexOf(':')) {
    const host = trimmed.slice(0, trimmed.indexOf(':'));
    if (isIP(host) === 4) return host;
  }
  return null;
}

export function getClientIp(req: Request): string {
  const vercelIp = normalizeCandidateIp(req.headers.get('x-vercel-forwarded-for')?.split(',')[0]);
  if (vercelIp) return vercelIp;

  const realIp = normalizeCandidateIp(req.headers.get('x-real-ip') ?? undefined);
  if (realIp) return realIp;

  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) {
    const parts = forwarded
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    for (let i = parts.length - 1; i >= 0; i--) {
      const valid = normalizeCandidateIp(parts[i]);
      if (valid) return valid;
    }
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

export async function readTextWithLimit(
  req: Request,
  maxBytes: number
): Promise<{ ok: true; text: string } | { ok: false; reason: 'too_large' }> {
  if (!checkBodySize(req, maxBytes)) {
    return { ok: false, reason: 'too_large' };
  }
  if (!req.body) {
    return { ok: true, text: '' };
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

  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { ok: true, text: new TextDecoder().decode(merged) };
}

export async function readJsonWithLimit(
  req: Request,
  maxBytes: number
): Promise<{ ok: true; data: unknown } | { ok: false; reason: 'too_large' | 'invalid_json' }> {
  const textRes = await readTextWithLimit(req, maxBytes);
  if (!textRes.ok) return textRes;
  if (!textRes.text) return { ok: false, reason: 'invalid_json' };
  try {
    return { ok: true, data: JSON.parse(textRes.text) as unknown };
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
