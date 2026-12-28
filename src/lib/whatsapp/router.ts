import crypto from 'node:crypto';
import { checkRateLimit, reserveIdempotencyKey } from '@/lib/security/rateLimit';
import {
  hashWhatsAppId,
  type ParsedWhatsAppMessage,
  parseWhatsAppWebhookMessages,
  sendWhatsAppText,
} from '@/lib/whatsapp/client';
import { generateWhatsAppReply } from '@/lib/whatsapp/handlers';

const PER_MESSAGE_TIMEOUT_MS = 18_000;

function hashSender(from: string): string {
  return crypto.createHash('sha256').update(from).digest('hex').slice(0, 16);
}

async function processSingleMessage(msg: ParsedWhatsAppMessage): Promise<boolean> {
  // Idempotency guard per hashed Meta `wamid` (24-hr TTL) — skip retries & fail closed on outage
  const idem = await reserveIdempotencyKey('wa-msg', hashWhatsAppId(msg.id), 86_400);
  if (idem === 'duplicate' || idem === 'unavailable') return false;

  const quota = await checkRateLimit('wa-sender', hashSender(msg.from), 12, 60);
  if (!quota.ok) return false;

  const reply = await Promise.race([
    generateWhatsAppReply(msg),
    new Promise<string>((resolve) =>
      setTimeout(
        () =>
          resolve(
            'Thanks for messaging Astras AI! Processing took a bit longer than usual — please try again shortly.'
          ),
        PER_MESSAGE_TIMEOUT_MS
      )
    ),
  ]);

  return sendWhatsAppText(msg.from, reply);
}

/**
 * Processes verified Meta WhatsApp Cloud API messages safely:
 * - Deduplicates repeated webhook deliveries by `wamid` (24h idempotency key)
 * - Rate limits per hashed sender (no PII in Redis keys)
 * - Runs messages concurrently with a bounded per-message timeout inside `after()`
 */
export async function handleWhatsAppWebhookPayload(
  payload: unknown
): Promise<{ handled: number; skipped: number }> {
  const messages = parseWhatsAppWebhookMessages(payload);
  if (messages.length === 0) return { handled: 0, skipped: 0 };

  const results = await Promise.allSettled(messages.map((msg) => processSingleMessage(msg)));
  let handled = 0;
  let skipped = 0;
  for (const r of results) {
    if (r.status === 'fulfilled' && r.value) handled += 1;
    else skipped += 1;
  }

  return { handled, skipped };
}
