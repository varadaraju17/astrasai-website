import { NextResponse } from 'next/server';
import { logEvent } from '@/lib/observability/logger';
import {
  getPublicAppBaseUrl,
  getQStashSigningKeys,
  verifyQStashSignature,
} from '@/lib/queue/qstash';
import { getRequestId } from '@/lib/security/http';
import { handleWhatsAppWebhookPayload } from '@/lib/whatsapp/router';

export const runtime = 'nodejs';
export const maxDuration = 60;

const MAX_JOB_BYTES = 64 * 1024;

/**
 * Upstash QStash worker endpoint for asynchronous WhatsApp webhook processing.
 * Verifies `Upstash-Signature` (HS256 JWT + SHA-256 body hash) and executes
 * heavy media/voice/RAG replies with a 60s budget and automatic QStash retries.
 */
export async function POST(req: Request) {
  const requestId = getRequestId(req);

  if (getQStashSigningKeys().length === 0) {
    return NextResponse.json(
      { error: 'Background queue signing keys are not configured.' },
      { status: 503, headers: { 'X-Request-Id': requestId } }
    );
  }

  const contentLength = Number(req.headers.get('content-length') || 0);
  if (Number.isFinite(contentLength) && contentLength > MAX_JOB_BYTES) {
    return NextResponse.json({ error: 'Payload too large.' }, { status: 413 });
  }

  const rawBody = await req.text();
  if (Buffer.byteLength(rawBody, 'utf8') > MAX_JOB_BYTES) {
    return NextResponse.json({ error: 'Payload too large.' }, { status: 413 });
  }

  const signature = req.headers.get('upstash-signature') || '';
  const baseUrl = getPublicAppBaseUrl();
  const expectedUrl = baseUrl ? `${baseUrl}/api/jobs/whatsapp-process` : undefined;

  if (!verifyQStashSignature({ signature, rawBody, expectedUrl })) {
    return NextResponse.json(
      { error: 'Invalid queue signature.' },
      { status: 401, headers: { 'X-Request-Id': requestId } }
    );
  }

  let payload: unknown;
  try {
    payload = JSON.parse(rawBody) as unknown;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const startedAt = Date.now();
  try {
    const summary = await handleWhatsAppWebhookPayload(payload);
    logEvent({
      event: 'whatsapp_qstash_job',
      requestId,
      status: 'ok',
      latencyMs: Date.now() - startedAt,
      meta: summary,
    });
    return NextResponse.json(
      { ok: true, requestId, summary },
      { status: 200, headers: { 'X-Request-Id': requestId } }
    );
  } catch (err) {
    const errName = err instanceof Error ? err.name : 'UnknownError';
    const errMessage = err instanceof Error ? err.message.slice(0, 180) : 'Unhandled error';
    logEvent({
      event: 'whatsapp_qstash_job',
      requestId,
      status: 'error',
      latencyMs: Date.now() - startedAt,
      meta: { errorName: errName, errorMessage: errMessage },
    });
    return NextResponse.json(
      { error: 'Job execution failed; retry requested.' },
      { status: 500, headers: { 'X-Request-Id': requestId } }
    );
  }
}
