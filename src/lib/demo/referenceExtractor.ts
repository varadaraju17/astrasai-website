import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import zlib from 'node:zlib';
import type { ReferenceSummary } from '@/types';
import { withinDeadline } from '@/lib/ai/deadline';
import { buildCacheKey, cacheGet, cacheSet, hashCacheKey } from '@/lib/cache/redisCache';
import { pinnedAddressLookup, resolvePublicHost } from '@/lib/demo/urlSafety';

const MAX_REF_COMPRESSED_BYTES = 512 * 1024;
const MAX_REF_HTML_BYTES = 1024 * 1024;
const MAX_REF_REDIRECTS = 2;
const REF_CACHE_TTL_SECONDS = 3600;
const PUBLIC_HTML_CACHE_TTL_SECONDS = 1800;
const ALLOWED_PORTS = new Set(['', '80', '443']);

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&mdash;/gi, '—')
    .replace(/&ndash;/gi, '–')
    .replace(/&hellip;/gi, '…')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => {
      const n = Number.parseInt(hex, 16);
      if (!Number.isFinite(n) || n < 0x20 || n > 0x10ffff || (n >= 0xd800 && n <= 0xdfff)) {
        return ' ';
      }
      return String.fromCodePoint(n);
    })
    .replace(/&#(\d+);/g, (_, code: string) => {
      const n = Number.parseInt(code, 10);
      if (!Number.isFinite(n) || n < 0x20 || n > 0x10ffff || (n >= 0xd800 && n <= 0xdfff)) {
        return ' ';
      }
      return String.fromCodePoint(n);
    });
}

function detectCharset(contentType: string): string {
  const match = contentType.match(/charset\s*=\s*["']?([a-z0-9._-]+)["']?/i);
  const raw = match?.[1]?.toLowerCase() ?? 'utf-8';
  try {
    // Validate that Node's TextDecoder supports the advertised label.
    new TextDecoder(raw);
    return raw;
  } catch {
    return 'utf-8';
  }
}

function decompressWithCap(raw: Buffer, encoding: string): Buffer {
  const opts = { maxOutputLength: MAX_REF_HTML_BYTES };
  if (encoding === 'gzip' || encoding === 'x-gzip') return zlib.gunzipSync(raw, opts);
  if (encoding === 'deflate') return zlib.inflateSync(raw, opts);
  if (encoding === 'br') return zlib.brotliDecompressSync(raw, opts);
  throw new Error('Unsupported reference response encoding');
}

function stripTags(html: string): string {
  return decodeHtmlEntities(html.replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractReferenceSummaryFromHtml(
  html: string,
  url: string
): ReferenceSummary | null {
  if (!html || html.length < 100) return null;

  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? stripTags(titleMatch[1]).slice(0, 140) : '';

  const metaDescMatch =
    html.match(/<meta[^>]*name=["']description["'][^>]*content=["']([\s\S]*?)["'][^>]*>/i) ||
    html.match(/<meta[^>]*content=["']([\s\S]*?)["'][^>]*name=["']description["'][^>]*>/i);
  const metaDescription = metaDescMatch ? stripTags(metaDescMatch[1]).slice(0, 260) : '';

  const sanitizedHtml = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ');

  const colorMatches = sanitizedHtml.match(/#[0-9a-fA-F]{6}\b/g) || [];
  const colorCounts = new Map<string, number>();
  for (const c of colorMatches) {
    const lower = c.toLowerCase();
    if (lower === '#ffffff' || lower === '#000000') continue;
    colorCounts.set(lower, (colorCounts.get(lower) || 0) + 1);
  }
  const colorHints = Array.from(colorCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([hex]) => hex);

  const navItems: string[] = [];
  const navBlockMatch = sanitizedHtml.match(/<nav[\s\S]*?<\/nav>/i);
  if (navBlockMatch) {
    const linkMatches = Array.from(navBlockMatch[0].matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/gi));
    for (const m of linkMatches) {
      const label = stripTags(m[1]).slice(0, 40);
      if (label && !navItems.includes(label)) navItems.push(label);
      if (navItems.length >= 8) break;
    }
  }

  const headings: string[] = [];
  const headingMatches = Array.from(sanitizedHtml.matchAll(/<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/gi));
  for (const m of headingMatches) {
    const text = stripTags(m[1]).slice(0, 120);
    if (text && !headings.includes(text)) headings.push(text);
    if (headings.length >= 12) break;
  }

  const mainMatch = sanitizedHtml.match(/<main[\s\S]*?<\/main>/i);
  const bodyMatch = sanitizedHtml.match(/<body[\s\S]*?<\/body>/i);
  const bodyExcerpt = stripTags(
    mainMatch ? mainMatch[0] : bodyMatch ? bodyMatch[0] : sanitizedHtml
  ).slice(0, 3500);

  return {
    url,
    title,
    metaDescription,
    headings,
    navItems,
    colorHints,
    bodyExcerpt,
  };
}

interface PinnedResponse {
  status: number;
  location: string;
  contentType: string;
  headers: Record<string, string>;
  body: string;
}

const CAPTURED_HEADERS = [
  'strict-transport-security',
  'content-security-policy',
  'x-content-type-options',
  'referrer-policy',
  'x-frame-options',
  'permissions-policy',
] as const;

function pickSafeHeaders(raw: http.IncomingHttpHeaders): Record<string, string> {
  const out: Record<string, string> = {};
  for (const name of CAPTURED_HEADERS) {
    const val = raw[name];
    if (typeof val === 'string' && val.trim()) {
      out[name] = val.trim().slice(0, 500);
    } else if (Array.isArray(val) && val.length > 0) {
      out[name] = val.join(', ').trim().slice(0, 500);
    }
  }
  return out;
}

/**
 * Fetches a URL while pinning DNS resolution to the pre-validated public IP,
 * preserving TLS SNI/certificate verification and defeating DNS rebinding (TOCTOU).
 */
function fetchPinnedHtml(
  url: URL,
  pinnedIp: string,
  family: 4 | 6,
  signal?: AbortSignal
): Promise<PinnedResponse> {
  return new Promise((resolve, reject) => {
    const isHttps = url.protocol === 'https:';
    const client = isHttps ? https : http;
    const hostname = url.hostname.replace(/^\[|\]$/g, '').replace(/\.$/, '');

    const req = client.request(
      {
        protocol: url.protocol,
        hostname,
        port: url.port ? Number(url.port) : isHttps ? 443 : 80,
        path: `${url.pathname}${url.search}`,
        method: 'GET',
        servername: isHttps && !net.isIP(hostname) ? hostname : undefined,
        lookup: pinnedAddressLookup(pinnedIp, family),
        agent: false,
        rejectUnauthorized: true,
        headers: {
          Host: url.host,
          'User-Agent': 'AstrasAI-PreviewBot/1.0 (+https://astrasai.in)',
          Accept: 'text/html,application/xhtml+xml',
          'Accept-Encoding': 'gzip, deflate, br',
        },
        timeout: 6000,
        signal,
      },
      (res) => {
        const status = res.statusCode ?? 0;
        const location = typeof res.headers.location === 'string' ? res.headers.location : '';
        const contentType =
          typeof res.headers['content-type'] === 'string'
            ? res.headers['content-type'].toLowerCase()
            : '';
        const safeHeaders = pickSafeHeaders(res.headers);

        if (status >= 300 && status < 400) {
          resolve({ status, location, contentType, headers: safeHeaders, body: '' });
          res.destroy();
          return;
        }
        if (
          status >= 400 ||
          (!contentType.includes('text/html') && !contentType.includes('application/xhtml+xml'))
        ) {
          resolve({ status, location, contentType, headers: safeHeaders, body: '' });
          res.destroy();
          return;
        }

        const chunks: Buffer[] = [];
        const encodingHeader = (res.headers['content-encoding'] || 'identity')
          .toString()
          .trim()
          .toLowerCase();
        const isCompressed = encodingHeader !== '' && encodingHeader !== 'identity';
        if (
          isCompressed &&
          encodingHeader !== 'gzip' &&
          encodingHeader !== 'x-gzip' &&
          encodingHeader !== 'deflate' &&
          encodingHeader !== 'br'
        ) {
          reject(new Error('Unsupported reference response encoding'));
          res.destroy();
          return;
        }
        const wireCap = isCompressed ? MAX_REF_COMPRESSED_BYTES : MAX_REF_HTML_BYTES;
        let received = 0;
        res.on('data', (chunk: Buffer) => {
          received += chunk.byteLength;
          if (received <= wireCap) {
            chunks.push(chunk);
          } else {
            reject(new Error('Reference response exceeded its size limit'));
            res.destroy();
          }
        });
        res.on('end', () => {
          try {
            const rawBuffer = Buffer.concat(chunks);
            const decodedBuffer = isCompressed
              ? decompressWithCap(rawBuffer, encodingHeader)
              : rawBuffer;
            const charset = detectCharset(contentType);
            const body = new TextDecoder(charset).decode(decodedBuffer);
            resolve({ status, location, contentType, headers: safeHeaders, body });
          } catch (err) {
            reject(err);
          }
        });
        res.on('close', () => {
          if (!res.complete) reject(new Error('Reference response was interrupted'));
        });
        res.on('error', reject);
      }
    );

    req.on('timeout', () => {
      req.destroy(new Error('Request timed out'));
    });
    req.on('error', reject);
    req.end();
  });
}

export interface PublicHtmlWithHeadersResult {
  html: string | null;
  finalUrl: string;
  statusCode: number;
  headers: Record<string, string>;
  note?: string;
}

/**
 * SSRF-safe public HTML fetcher that also returns a strict allowlist of
 * security-relevant response headers (without using cache so headers stay fresh).
 */
export async function fetchPublicHtmlWithHeaders(
  startUrl: URL,
  upstreamSignal?: AbortSignal
): Promise<PublicHtmlWithHeadersResult> {
  const signal = AbortSignal.any([
    ...(upstreamSignal ? [upstreamSignal] : []),
    AbortSignal.timeout(8_000),
  ]);
  if (
    (startUrl.protocol !== 'https:' && startUrl.protocol !== 'http:') ||
    startUrl.username ||
    startUrl.password
  ) {
    return {
      html: null,
      finalUrl: startUrl.toString(),
      statusCode: 0,
      headers: {},
      note: 'URL must point to a public HTTP/HTTPS website.',
    };
  }

  let currentUrl = startUrl;
  for (let hop = 0; hop <= MAX_REF_REDIRECTS; hop++) {
    if (!ALLOWED_PORTS.has(currentUrl.port)) {
      return {
        html: null,
        finalUrl: currentUrl.toString(),
        statusCode: 0,
        headers: {},
        note: 'URL must use standard HTTP/HTTPS ports (80 or 443).',
      };
    }

    const resolved = await withinDeadline(resolvePublicHost(currentUrl.hostname), signal).catch(
      () => ({ ok: false as const })
    );
    if (!resolved.ok) {
      return {
        html: null,
        finalUrl: currentUrl.toString(),
        statusCode: 0,
        headers: {},
        note: 'URL must point to a public website (private or local addresses are blocked).',
      };
    }

    let res: PinnedResponse;
    try {
      res = await fetchPinnedHtml(currentUrl, resolved.address, resolved.family, signal);
    } catch {
      return {
        html: null,
        finalUrl: currentUrl.toString(),
        statusCode: 0,
        headers: {},
        note: 'Could not reach the website (timed out or blocked).',
      };
    }

    if (res.status >= 300 && res.status < 400) {
      if (!res.location || hop === MAX_REF_REDIRECTS) {
        return {
          html: null,
          finalUrl: currentUrl.toString(),
          statusCode: res.status,
          headers: res.headers,
          note: 'Too many redirects.',
        };
      }
      try {
        const nextUrl = new URL(res.location, currentUrl);
        if (
          (nextUrl.protocol !== 'http:' && nextUrl.protocol !== 'https:') ||
          nextUrl.username ||
          nextUrl.password ||
          !ALLOWED_PORTS.has(nextUrl.port)
        ) {
          return {
            html: null,
            finalUrl: currentUrl.toString(),
            statusCode: res.status,
            headers: res.headers,
            note: 'Redirected to an unsupported URL.',
          };
        }
        currentUrl = nextUrl;
        continue;
      } catch {
        return {
          html: null,
          finalUrl: currentUrl.toString(),
          statusCode: res.status,
          headers: res.headers,
          note: 'Invalid redirect URL.',
        };
      }
    }

    if (res.status >= 400 || res.status === 0) {
      return {
        html: null,
        finalUrl: currentUrl.toString(),
        statusCode: res.status,
        headers: res.headers,
        note: `Website returned HTTP ${res.status}.`,
      };
    }

    if (
      !res.contentType.includes('text/html') &&
      !res.contentType.includes('application/xhtml+xml')
    ) {
      return {
        html: null,
        finalUrl: currentUrl.toString(),
        statusCode: res.status,
        headers: res.headers,
        note: 'URL did not return an HTML webpage.',
      };
    }

    return {
      html: res.body,
      finalUrl: currentUrl.toString(),
      statusCode: res.status,
      headers: res.headers,
    };
  }

  return {
    html: null,
    finalUrl: currentUrl.toString(),
    statusCode: 0,
    headers: {},
    note: 'Could not read website.',
  };
}

export async function fetchPublicHtml(
  startUrl: URL,
  upstreamSignal?: AbortSignal
): Promise<{ html: string | null; finalUrl: string; note?: string }> {
  const signal = AbortSignal.any([
    ...(upstreamSignal ? [upstreamSignal] : []),
    AbortSignal.timeout(8_000),
  ]);
  if (
    (startUrl.protocol !== 'https:' && startUrl.protocol !== 'http:') ||
    startUrl.username ||
    startUrl.password
  ) {
    return {
      html: null,
      finalUrl: startUrl.toString(),
      note: 'URL must point to a public HTTP/HTTPS website.',
    };
  }

  const htmlCacheKey = buildCacheKey('html-v1', hashCacheKey(startUrl.toString()));
  const cached = await cacheGet<{ html: string; finalUrl: string }>(htmlCacheKey, signal);
  if (cached && typeof cached.html === 'string' && typeof cached.finalUrl === 'string') {
    return { html: cached.html, finalUrl: cached.finalUrl };
  }

  let currentUrl = startUrl;
  for (let hop = 0; hop <= MAX_REF_REDIRECTS; hop++) {
    if (!ALLOWED_PORTS.has(currentUrl.port)) {
      return {
        html: null,
        finalUrl: currentUrl.toString(),
        note: 'URL must use standard HTTP/HTTPS ports (80 or 443).',
      };
    }

    const resolved = await withinDeadline(resolvePublicHost(currentUrl.hostname), signal).catch(
      () => ({ ok: false as const })
    );
    if (!resolved.ok) {
      return {
        html: null,
        finalUrl: currentUrl.toString(),
        note: 'URL must point to a public website (private or local addresses are blocked).',
      };
    }

    let res: PinnedResponse;
    try {
      res = await fetchPinnedHtml(currentUrl, resolved.address, resolved.family, signal);
    } catch {
      return {
        html: null,
        finalUrl: currentUrl.toString(),
        note: 'Could not reach the website (timed out or blocked).',
      };
    }

    if (res.status >= 300 && res.status < 400) {
      if (!res.location || hop === MAX_REF_REDIRECTS) {
        return { html: null, finalUrl: currentUrl.toString(), note: 'Too many redirects.' };
      }
      try {
        const nextUrl = new URL(res.location, currentUrl);
        if (
          (nextUrl.protocol !== 'http:' && nextUrl.protocol !== 'https:') ||
          nextUrl.username ||
          nextUrl.password ||
          !ALLOWED_PORTS.has(nextUrl.port)
        ) {
          return {
            html: null,
            finalUrl: currentUrl.toString(),
            note: 'Redirected to an unsupported URL.',
          };
        }
        currentUrl = nextUrl;
        continue;
      } catch {
        return { html: null, finalUrl: currentUrl.toString(), note: 'Invalid redirect URL.' };
      }
    }

    if (res.status >= 400 || res.status === 0) {
      return {
        html: null,
        finalUrl: currentUrl.toString(),
        note: `Website returned HTTP ${res.status}.`,
      };
    }

    if (
      !res.contentType.includes('text/html') &&
      !res.contentType.includes('application/xhtml+xml')
    ) {
      return {
        html: null,
        finalUrl: currentUrl.toString(),
        note: 'URL did not return an HTML webpage.',
      };
    }

    if (res.body.length <= 256 * 1024) {
      const cacheWrite = cacheSet(
        htmlCacheKey,
        { html: res.body, finalUrl: currentUrl.toString() },
        PUBLIC_HTML_CACHE_TTL_SECONDS
      );
      await withinDeadline(cacheWrite, signal).catch(() => {});
    }
    return { html: res.body, finalUrl: currentUrl.toString() };
  }

  return { html: null, finalUrl: currentUrl.toString(), note: 'Could not read website.' };
}

export async function fetchReferenceSummary(
  startUrl: URL,
  upstreamSignal?: AbortSignal
): Promise<{ summary: ReferenceSummary | null; note?: string }> {
  const signal = AbortSignal.any([
    ...(upstreamSignal ? [upstreamSignal] : []),
    AbortSignal.timeout(8_000),
  ]);
  if (
    (startUrl.protocol !== 'https:' && startUrl.protocol !== 'http:') ||
    startUrl.username ||
    startUrl.password
  ) {
    return { summary: null, note: 'Reference URL must point to a public HTTP/HTTPS website.' };
  }
  const cacheKey = buildCacheKey('ref-v23', hashCacheKey(startUrl.toString()));
  const cached = await cacheGet<ReferenceSummary>(cacheKey, signal);
  if (cached) {
    return { summary: cached };
  }

  let currentUrl = startUrl;

  for (let hop = 0; hop <= MAX_REF_REDIRECTS; hop++) {
    if (!ALLOWED_PORTS.has(currentUrl.port)) {
      return {
        summary: null,
        note: 'Reference URL must use standard HTTP/HTTPS ports (80 or 443). Generated from your brief instead.',
      };
    }

    const resolved = await withinDeadline(resolvePublicHost(currentUrl.hostname), signal).catch(
      () => ({ ok: false as const })
    );
    if (!resolved.ok) {
      return {
        summary: null,
        note: 'Reference URL must point to a public website (private or local addresses are blocked). Generated from your brief instead.',
      };
    }

    let res: PinnedResponse;
    try {
      res = await fetchPinnedHtml(currentUrl, resolved.address, resolved.family, signal);
    } catch {
      return {
        summary: null,
        note: 'Could not reach the reference website (timed out or blocked). Generated from your brief instead.',
      };
    }

    if (res.status >= 300 && res.status < 400) {
      if (!res.location || hop === MAX_REF_REDIRECTS) {
        return {
          summary: null,
          note: 'Reference website redirected too many times. Generated from your brief instead.',
        };
      }
      try {
        const nextUrl = new URL(res.location, currentUrl);
        if (
          (nextUrl.protocol !== 'http:' && nextUrl.protocol !== 'https:') ||
          nextUrl.username ||
          nextUrl.password ||
          !ALLOWED_PORTS.has(nextUrl.port)
        ) {
          return {
            summary: null,
            note: 'Reference website redirected to an unsupported URL. Generated from your brief instead.',
          };
        }
        currentUrl = nextUrl;
        continue;
      } catch {
        return {
          summary: null,
          note: 'Reference website returned an invalid redirect. Generated from your brief instead.',
        };
      }
    }

    if (res.status >= 400 || res.status === 0) {
      return {
        summary: null,
        note: `Reference website returned HTTP ${res.status}. Generated from your brief instead.`,
      };
    }

    if (
      !res.contentType.includes('text/html') &&
      !res.contentType.includes('application/xhtml+xml')
    ) {
      return {
        summary: null,
        note: 'Reference URL did not return an HTML webpage. Generated from your brief instead.',
      };
    }

    const summary = extractReferenceSummaryFromHtml(res.body, currentUrl.toString());
    if (!summary) {
      return {
        summary: null,
        note: 'Reference website returned very little HTML content. Generated from your brief instead.',
      };
    }
    const cacheWrite = cacheSet(cacheKey, summary, REF_CACHE_TTL_SECONDS);
    if (signal) await withinDeadline(cacheWrite, signal).catch(() => {});
    else await cacheWrite;
    return { summary };
  }

  return {
    summary: null,
    note: 'Could not read reference website. Generated from your brief instead.',
  };
}
