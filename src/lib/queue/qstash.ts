import crypto from 'node:crypto';
import { logEvent } from '@/lib/observability/logger';

export interface EnqueueJobOptions {
  /** Relative internal route path starting with `/api/jobs/`. */
  targetPath: `/api/jobs/${string}`;
  payload: unknown;
  requestId: string;
  dedupId?: string;
  delaySeconds?: number;
  timeoutSeconds?: number;
  retries?: number;
}

export interface EnqueueJobResult {
  queued: boolean;
  messageId?: string;
  reason?: 'unconfigured' | 'failed';
}

function getQStashEndpoint(): string {
  return (process.env.QSTASH_URL?.trim() || 'https://qstash.upstash.io').replace(/\/+$/, '');
}

export function getPublicAppBaseUrl(): string | null {
  const candidates = [
    process.env.APP_BASE_URL,
    process.env.NEXT_PUBLIC_SITE_URL,
    process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : '',
  ];
  for (const raw of candidates) {
    const trimmed = raw?.trim().replace(/\/+$/, '');
    if (!trimmed) continue;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.origin;
      }
    } catch {
      continue;
    }
  }
  return null;
}

export function isQStashConfigured(): boolean {
  const token = process.env.QSTASH_TOKEN?.trim() || '';
  if (!token || token.toLowerCase().startsWith('your_')) return false;
  const baseUrl = getPublicAppBaseUrl();
  if (!baseUrl) return false;
  // QStash cannot deliver to localhost / loopback addresses.
  const host = new URL(baseUrl).hostname.toLowerCase();
  return host !== 'localhost' && host !== '127.0.0.1' && host !== '::1';
}

export function getQStashSigningKeys(): string[] {
  return [
    process.env.QSTASH_CURRENT_SIGNING_KEY?.trim() || '',
    process.env.QSTASH_NEXT_SIGNING_KEY?.trim() || '',
  ].filter((k) => k.length > 0 && !k.toLowerCase().startsWith('your_'));
}

/**
 * Publishes an async background job to Upstash QStash so long-running tasks
 * (WhatsApp media/RAG replies, retries) execute outside the caller's HTTP timeout.
 * Falls back cleanly with `{ queued: false }` when QStash is not configured.
 */
export async function enqueueBackgroundJob(opts: EnqueueJobOptions): Promise<EnqueueJobResult> {
  if (!isQStashConfigured()) {
    return { queued: false, reason: 'unconfigured' };
  }

  const token = process.env.QSTASH_TOKEN!.trim();
  const baseUrl = getPublicAppBaseUrl()!;
  const destinationUrl = `${baseUrl}${opts.targetPath}`;
  const publishUrl = `${getQStashEndpoint()}/v2/publish/${destinationUrl}`;

  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
    'Upstash-Retries': String(Math.min(3, Math.max(0, opts.retries ?? 2))),
    'Upstash-Forward-X-Request-Id': opts.requestId,
  };
  if (opts.dedupId) {
    headers['Upstash-Deduplication-Id'] = opts.dedupId.slice(0, 128);
  }
  if (typeof opts.delaySeconds === 'number' && opts.delaySeconds > 0) {
    headers['Upstash-Delay'] = `${Math.floor(opts.delaySeconds)}s`;
  }
  if (typeof opts.timeoutSeconds === 'number' && opts.timeoutSeconds > 0) {
    headers['Upstash-Timeout'] = `${Math.min(120, Math.floor(opts.timeoutSeconds))}s`;
  }

  try {
    const res = await fetch(publishUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify(opts.payload),
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) {
      logEvent({
        event: 'qstash_enqueue',
        requestId: opts.requestId,
        status: 'error',
        meta: { targetPath: opts.targetPath, httpStatus: res.status },
      });
      return { queued: false, reason: 'failed' };
    }
    const data = (await res.json().catch(() => null)) as { messageId?: string } | null;
    logEvent({
      event: 'qstash_enqueue',
      requestId: opts.requestId,
      status: 'ok',
      meta: { targetPath: opts.targetPath },
    });
    return { queued: true, messageId: data?.messageId };
  } catch {
    logEvent({
      event: 'qstash_enqueue',
      requestId: opts.requestId,
      status: 'error',
      meta: { targetPath: opts.targetPath, errorName: 'FetchError' },
    });
    return { queued: false, reason: 'failed' };
  }
}

function timingSafeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function base64UrlDecode(segment: string): Buffer | null {
  try {
    const padded = segment.replace(/-/g, '+').replace(/_/g, '/');
    const padLen = (4 - (padded.length % 4)) % 4;
    return Buffer.from(`${padded}${'='.repeat(padLen)}`, 'base64');
  } catch {
    return null;
  }
}

function base64UrlEncode(buf: Buffer): string {
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/**
 * Verifies an Upstash QStash `Upstash-Signature` HS256 JWT using pure Node crypto.
 * Checks algorithm, key signature (current or next rotated key), expiry, `nbf`,
 * optional destination `sub` URL, and SHA-256 body hash with constant-time compare.
 */
export function verifyQStashSignature(params: {
  signature: string;
  rawBody: string;
  expectedUrl?: string;
  signingKeys?: string[];
  nowSeconds?: number;
}): boolean {
  const keys = (params.signingKeys ?? getQStashSigningKeys()).filter((k) => k.length > 0);
  if (keys.length === 0) return false;

  const parts = params.signature.trim().split('.');
  if (parts.length !== 3) return false;
  const [headerB64, payloadB64, sigB64] = parts;
  if (!headerB64 || !payloadB64 || !sigB64) return false;

  const headerBuf = base64UrlDecode(headerB64);
  const payloadBuf = base64UrlDecode(payloadB64);
  if (!headerBuf || !payloadBuf) return false;

  let header: { alg?: unknown };
  let payload: { exp?: unknown; nbf?: unknown; sub?: unknown; body?: unknown };
  try {
    header = JSON.parse(headerBuf.toString('utf8')) as { alg?: unknown };
    payload = JSON.parse(payloadBuf.toString('utf8')) as {
      exp?: unknown;
      nbf?: unknown;
      sub?: unknown;
      body?: unknown;
    };
  } catch {
    return false;
  }

  if (header.alg !== 'HS256') return false;

  const signingInput = `${headerB64}.${payloadB64}`;
  const validSig = keys.some((secret) => {
    const expectedSig = base64UrlEncode(
      crypto.createHmac('sha256', secret).update(signingInput).digest()
    );
    return timingSafeStringEqual(sigB64, expectedSig);
  });
  if (!validSig) return false;

  const now = params.nowSeconds ?? Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== 'number' || payload.exp < now - 5) return false;
  if (typeof payload.nbf === 'number' && payload.nbf > now + 5) return false;

  if (
    params.expectedUrl &&
    (typeof payload.sub !== 'string' || payload.sub !== params.expectedUrl)
  ) {
    return false;
  }

  if (typeof payload.body !== 'string' || !payload.body) return false;
  const actualHash = base64UrlEncode(
    crypto.createHash('sha256').update(params.rawBody, 'utf8').digest()
  );
  // Upstash emits base64url (or standard base64 with trailing `=`) body hashes.
  const normalizedClaimHash = payload.body
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  return timingSafeStringEqual(normalizedClaimHash, actualHash);
}
