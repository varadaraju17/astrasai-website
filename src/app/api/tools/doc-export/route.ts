import { NextResponse } from 'next/server';
import { z } from 'zod';
import { docDocumentSchema } from '@/lib/agent/schemas';
import { documentToCsv, documentToMarkdown } from '@/lib/agent/skills/docStudio';
import { getOptionalAuthUser } from '@/lib/auth/session';
import {
  forbiddenOriginResponse,
  getClientIp,
  getRequestId,
  isAllowedOrigin,
  payloadTooLargeResponse,
  rateLimitedResponse,
  readJsonWithLimit,
} from '@/lib/security/http';
import { logEvent } from '@/lib/observability/logger';
import { checkRateLimit } from '@/lib/security/rateLimit';
import { getSystemSettings, isSkillEnabled } from '@/lib/system/settings';

export const runtime = 'nodejs';
export const maxDuration = 30;

const MAX_EXPORT_BYTES = 15 * 1024 * 1024; // 15 MB cap

const exportSchema = z.object({
  format: z.enum(['pdf', 'xlsx', 'docx', 'pptx', 'csv', 'md']),
  document: docDocumentSchema,
});

function safeFileSlug(title: string): string {
  const cleaned = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return cleaned || 'astras-document';
}

async function readStreamWithLimit(
  body: ReadableStream<Uint8Array>,
  maxBytes: number
): Promise<Uint8Array | null> {
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => {});
        return null;
      }
      chunks.push(value);
    }
    const merged = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      merged.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return merged;
  } catch {
    await reader.cancel().catch(() => {});
    return null;
  }
}

export async function POST(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();

  try {
    const settings = await getSystemSettings();
    if (!isSkillEnabled(settings, 'doc_studio')) {
      const user = await getOptionalAuthUser(req);
      if (user?.role !== 'admin') {
        return NextResponse.json(
          { error: 'Document export is currently paused by the administrator.' },
          { status: 503 }
        );
      }
    }
  } catch {
    return NextResponse.json({ error: 'Tool settings unavailable.' }, { status: 503 });
  }

  const quota = await checkRateLimit('doc-export', getClientIp(req), 20, 60, req.signal, {
    failClosed: true,
  });
  if (!quota.ok) {
    return rateLimitedResponse(
      'Too many document exports. Please wait a moment.',
      quota.retryAfter
    );
  }

  const bodyResult = await readJsonWithLimit(req, 1_500_000);
  if (!bodyResult.ok) {
    return bodyResult.reason === 'too_large'
      ? payloadTooLargeResponse()
      : NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const parsed = exportSchema.safeParse(bodyResult.data);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid document export request.' }, { status: 400 });
  }

  const { format, document } = parsed.data;
  const slug = safeFileSlug(document.title);

  // Instant CSV and Markdown exports directly in Next.js
  if (format === 'csv') {
    return new NextResponse(documentToCsv(document), {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${slug}.csv"`,
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'no-store',
      },
    });
  }
  if (format === 'md') {
    return new NextResponse(documentToMarkdown(document), {
      status: 200,
      headers: {
        'Content-Type': 'text/markdown; charset=utf-8',
        'Content-Disposition': `attachment; filename="${slug}.md"`,
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'no-store',
      },
    });
  }

  // Binary Office/PDF formats run on the document export microservice
  const fastApiUrl = process.env.FASTAPI_URL?.trim().replace(/\/+$/, '') || '';
  const secret = process.env.FASTAPI_SHARED_SECRET?.trim() || '';
  if (!fastApiUrl || !secret) {
    return NextResponse.json(
      { error: 'PDF/Office export backend is not configured yet. CSV and Markdown work now.' },
      { status: 503 }
    );
  }

  const requestId = getRequestId(req);
  const startedAt = Date.now();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Request-Id': requestId,
    'X-Internal-Secret': secret,
  };

  try {
    const upstream = await fetch(`${fastApiUrl}/export-doc`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ format, document }),
      signal: AbortSignal.any([req.signal, AbortSignal.timeout(25_000)]),
    });
    logEvent({
      event: 'doc_export',
      requestId,
      status: upstream.ok ? 'ok' : 'error',
      latencyMs: Date.now() - startedAt,
      meta: { format, httpStatus: upstream.status },
    });
    if (!upstream.ok || !upstream.body) {
      await upstream.body?.cancel().catch(() => {});
      const retryAfter = upstream.headers.get('retry-after');
      if (upstream.status === 503 && retryAfter && /^\d{1,3}$/.test(retryAfter)) {
        return NextResponse.json(
          { error: 'Document exports are busy. Try again shortly.' },
          { status: 503, headers: { 'Retry-After': retryAfter, 'X-Request-Id': requestId } }
        );
      }
      return NextResponse.json(
        { error: 'Could not generate that file format right now. Try CSV or Markdown.' },
        { status: 502, headers: { 'X-Request-Id': requestId } }
      );
    }

    const contentLength = Number(upstream.headers.get('content-length') || 0);
    if (Number.isFinite(contentLength) && contentLength > MAX_EXPORT_BYTES) {
      await upstream.body.cancel().catch(() => {});
      return NextResponse.json(
        { error: 'Generated document exceeds the 15 MB export limit. Try CSV or Markdown.' },
        { status: 413, headers: { 'X-Request-Id': requestId } }
      );
    }

    const bytes = await readStreamWithLimit(upstream.body, MAX_EXPORT_BYTES);
    if (!bytes) {
      return NextResponse.json(
        { error: 'Generated document exceeds the 15 MB export limit or failed to transfer.' },
        { status: 502, headers: { 'X-Request-Id': requestId } }
      );
    }

    const contentType = upstream.headers.get('content-type') || 'application/octet-stream';
    return new NextResponse(Buffer.from(bytes), {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Content-Disposition': `attachment; filename="${slug}.${format}"`,
        'X-Content-Type-Options': 'nosniff',
        'X-Request-Id': requestId,
        'Cache-Control': 'no-store',
      },
    });
  } catch {
    return NextResponse.json(
      { error: 'Document export backend timed out. Try CSV or Markdown.' },
      { status: 502 }
    );
  }
}
