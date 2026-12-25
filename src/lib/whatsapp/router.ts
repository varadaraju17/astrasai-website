import crypto from 'node:crypto';
import { checkRateLimit } from '@/lib/security/rateLimit';
import { parseWhatsAppWebhookMessages, sendWhatsAppText } from '@/lib/whatsapp/client';
import { generateWhatsAppReply } from '@/lib/whatsapp/handlers';

function hashSender(from: string): string {
  return crypto.createHash('sha256').update(from).digest('hex').slice(0, 16);
}

/**
 * Processes verified Meta WhatsApp Cloud API messages safely:
 * - Rate limits per hashed sender (prevents quota/abuse drain without logging phone numbers)
 * - Replies via Meta Graph API within the free 24-hr inbound service window
 */
export async function handleWhatsAppWebhookPayload(
  payload: unknown
): Promise<{ handled: number; skipped: number }> {
  const messages = parseWhatsAppWebhookMessages(payload);
  let handled = 0;
  let skipped = 0;

  for (const msg of messages) {
    const quota = await checkRateLimit('wa-sender', hashSender(msg.from), 12, 60);
    if (!quota.ok) {
      skipped += 1;
      continue;
    }

    const reply = await generateWhatsAppReply(msg);
    const sent = await sendWhatsAppText(msg.from, reply);
    if (sent) handled += 1;
    else skipped += 1;
  }

  return { handled, skipped };
}
