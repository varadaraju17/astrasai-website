import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { handleWhatsAppWebhookPayload } from '@/lib/whatsapp/router';

export const runtime = 'nodejs';
export const maxDuration = 30;

/**
 * Meta WhatsApp Business API webhook endpoint.
 * - GET handles Meta's one-time subscription challenge (`WHATSAPP_VERIFY_TOKEN`).
 * - POST validates `X-Hub-Signature-256` HMAC using `WHATSAPP_APP_SECRET`,
 *   then dispatches inbound text, demo requests, voice notes, and receipt photos.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const mode = url.searchParams.get('hub.mode');
  const token = url.searchParams.get('hub.verify_token');
  const challenge = url.searchParams.get('hub.challenge');
  const expected = process.env.WHATSAPP_VERIFY_TOKEN?.trim() || '';

  if (mode === 'subscribe' && expected && token === expected && challenge) {
    return new NextResponse(challenge, { status: 200 });
  }
  return NextResponse.json({ error: 'Webhook verification failed.' }, { status: 403 });
}

export async function POST(req: Request) {
  const appSecret = process.env.WHATSAPP_APP_SECRET?.trim() || '';
  if (!appSecret) {
    return NextResponse.json(
      { error: 'WhatsApp integration is not yet activated for this workspace.' },
      { status: 503 }
    );
  }

  const signature = req.headers.get('x-hub-signature-256') || '';
  const rawBody = await req.text();
  if (rawBody.length > 64 * 1024) {
    return NextResponse.json({ error: 'Payload too large.' }, { status: 413 });
  }

  const expected = `sha256=${crypto.createHmac('sha256', appSecret).update(rawBody).digest('hex')}`;
  const sigBuf = Buffer.from(signature);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return NextResponse.json({ error: 'Invalid webhook signature.' }, { status: 401 });
  }

  try {
    const payload = JSON.parse(rawBody) as unknown;
    await handleWhatsAppWebhookPayload(payload);
  } catch {
    // Always acknowledge valid Meta webhook deliveries to avoid endless retry storms
  }

  return NextResponse.json({ received: true }, { status: 200 });
}
