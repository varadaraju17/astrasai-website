import { NextResponse } from 'next/server';
import { z } from 'zod';
import { docDocumentSchema } from '@/lib/agent/schemas';
import { documentToCsv, documentToMarkdown } from '@/lib/agent/skills/docStudio';
import {
  forbiddenOriginResponse,
  getRequestId,
  isAllowedOrigin,
  payloadTooLargeResponse,
  readJsonWithLimit,
} from '@/lib/security/http';
import { logEvent } from '@/lib/observability/logger';

export const runtime = 'nodejs';
export const maxDuration = 30;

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

export async function POST(req: Request) {
  if (!isAllowedOrigin(req)) return forbiddenOriginResponse();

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

  // Instant 0-dependency CSV and Markdown exports directly in Next.js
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

  // Binary Office/PDF formats run on slim pure-Python FastAPI microservice (Cloud Run)
  const fastApiUrl = process.env.FASTAPI_URL?.trim().replace(/\/+$/, '') || '';
  if (!fastApiUrl) {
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
  };
  const secret = process.env.FASTAPI_SHARED_SECRET?.trim() || '';
  if (secret) headers['X-Internal-Secret'] = secret;

  try {
    const upstream = await fetch(`${fastApiUrl}/export-doc`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ format, document }),
      signal: AbortSignal.timeout(25_000),
    });
    logEvent({
      event: 'doc_export',
      requestId,
      status: upstream.ok ? 'ok' : 'error',
      latencyMs: Date.now() - startedAt,
      meta: { format, httpStatus: upstream.status },
    });
    if (!upstream.ok) {
      return NextResponse.json(
        { error: 'Could not generate that file format right now. Try CSV or Markdown.' },
        { status: 502, headers: { 'X-Request-Id': requestId } }
      );
    }
    const bytes = await upstream.arrayBuffer();
    const contentType =
      upstream.headers.get('content-type') || 'application/octet-stream';
    return new NextResponse(bytes, {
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
