import crypto from 'node:crypto';
import { after, NextResponse } from 'next/server';
import { logEvent } from '@/lib/observability/logger';
import { enqueueBackgroundJob, isQStashConfigured } from '@/lib/queue/qstash';
import { getRequestId } from '@/lib/security/http';
import { handleWhatsAppWebhookPayload } from '@/lib/whatsapp/router';

export const runtime = 'nodejs';
export const maxDuration = 30;

const MAX_WEBHOOK_BYTES = 64 * 1024;

function timingSafeEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Meta WhatsApp Business API webhook endpoint.
 * - GET handles Meta's one-time subscription challenge with timing-safe token comparison.
 * - POST validates `X-Hub-Signature-256` HMAC, replies `200` immediately to Meta,
 *   and processes voice/image/RAG replies asynchronously via Next.js `after()`.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const mode = url.searchParams.get('hub.mode') || '';
  const token = url.searchParams.get('hub.verify_token') || '';
  const challenge = url.searchParams.get('hub.challenge') || '';
  const expected = process.env.WHATSAPP_VERIFY_TOKEN?.trim() || '';

  if (mode === 'subscribe' && expected && token && timingSafeEquals(token, expected) && challenge) {
    return new NextResponse(challenge, { status: 200 });
  }
  return NextResponse.json({ error: 'Webhook verification failed.' }, { status: 403 });
}

export async function POST(req: Request) {
  const requestId = getRequestId(req);
  const appSecret = process.env.WHATSAPP_APP_SECRET?.trim() || '';
  if (!appSecret) {
    return NextResponse.json(
      { error: 'WhatsApp integration is not yet activated for this workspace.' },
      { status: 503 }
    );
  }

  const contentLength = Number(req.headers.get('content-length') || 0);
  if (Number.isFinite(contentLength) && contentLength > MAX_WEBHOOK_BYTES) {
    return NextResponse.json({ error: 'Payload too large.' }, { status: 413 });
  }

  const signature = req.headers.get('x-hub-signature-256') || '';
  const rawBody = await req.text();
  if (Buffer.byteLength(rawBody, 'utf8') > MAX_WEBHOOK_BYTES) {
    return NextResponse.json({ error: 'Payload too large.' }, { status: 413 });
  }

  const expected = `sha256=${crypto.createHmac('sha256', appSecret).update(rawBody).digest('hex')}`;
  if (!timingSafeEquals(signature, expected)) {
    return NextResponse.json({ error: 'Invalid webhook signature.' }, { status: 401 });
  }

  let payload: unknown;
  try {
    payload = JSON.parse(rawBody) as unknown;
  } catch {
    return NextResponse.json({ received: true }, { status: 200 });
  }

  // Prefer Upstash QStash when configured (60s worker + automatic retries).
  if (isQStashConfigured()) {
    const dedupId = `wa-${crypto.createHash('sha256').update(rawBody).digest('hex').slice(0, 32)}`;
    const enqueued = await enqueueBackgroundJob({
      targetPath: '/api/jobs/whatsapp-process',
      payload,
      requestId,
      dedupId,
      timeoutSeconds: 60,
      retries: 2,
    });
    if (enqueued.queued) {
      return NextResponse.json(
        { received: true, queued: true, requestId },
        { status: 200, headers: { 'X-Request-Id': requestId } }
      );
    }
  }

  // Fallback: acknowledge Meta immediately (<1s) and execute via Next.js `after()`
  after(async () => {
    const startedAt = Date.now();
    try {
      const summary = await handleWhatsAppWebhookPayload(payload);
      logEvent({
        event: 'whatsapp_webhook_job',
        requestId,
        status: 'ok',
        latencyMs: Date.now() - startedAt,
        meta: summary,
      });
    } catch (err) {
      const errName = err instanceof Error ? err.name : 'UnknownError';
      const errMessage = err instanceof Error ? err.message.slice(0, 180) : 'Unhandled error';
      logEvent({
        event: 'whatsapp_webhook_job',
        requestId,
        status: 'error',
        latencyMs: Date.now() - startedAt,
        meta: { errorName: errName, errorMessage: errMessage },
      });
    }
  });

  return NextResponse.json(
    { received: true, requestId },
    { status: 200, headers: { 'X-Request-Id': requestId } }
  );
}
