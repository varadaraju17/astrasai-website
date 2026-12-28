import crypto from 'node:crypto';
import { z } from 'zod';

const GRAPH_VERSION = 'v25.0';
const MAX_MEDIA_BYTES = 3_500_000;
const MAX_TEXT_CHARS = 4000;
const MAX_MEDIA_REDIRECTS = 3;

const ALLOWED_MEDIA_HOST_RE = /(?:^|\.)(?:fbsbx\.com|fbcdn\.net|whatsapp\.net)$/i;

export interface ParsedWhatsAppMessage {
  id: string;
  from: string;
  profileName: string;
  type: 'text' | 'audio' | 'image' | 'other';
  text?: string;
  mediaId?: string;
  mimeType?: string;
}

const webhookPayloadSchema = z.object({
  entry: z
    .array(
      z.object({
        changes: z
          .array(
            z.object({
              value: z
                .object({
                  contacts: z
                    .array(
                      z.object({
                        wa_id: z.string().optional(),
                        profile: z.object({ name: z.string().optional() }).optional(),
                      })
                    )
                    .optional(),
                  messages: z
                    .array(
                      z.object({
                        id: z.string().optional(),
                        from: z.string().optional(),
                        type: z.string().optional(),
                        text: z.object({ body: z.string().optional() }).optional(),
                        audio: z
                          .object({ id: z.string().optional(), mime_type: z.string().optional() })
                          .optional(),
                        image: z
                          .object({
                            id: z.string().optional(),
                            mime_type: z.string().optional(),
                            caption: z.string().optional(),
                          })
                          .optional(),
                      })
                    )
                    .optional(),
                })
                .optional(),
            })
          )
          .optional(),
      })
    )
    .optional(),
});

export function hashWhatsAppId(rawId: string): string {
  return crypto.createHash('sha256').update(rawId).digest('hex').slice(0, 32);
}

/**
 * SSRF allowlist for Meta WhatsApp media download URLs (`*.fbsbx.com`, `*.fbcdn.net`, `*.whatsapp.net`).
 */
export function isAllowedMetaMediaUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    return ALLOWED_MEDIA_HOST_RE.test(parsed.hostname);
  } catch {
    return false;
  }
}

/**
 * Extracts valid inbound user messages from a Meta Cloud API webhook payload.
 * Status updates (`sent`, `delivered`, `read`) are safely ignored.
 */
export function parseWhatsAppWebhookMessages(payload: unknown): ParsedWhatsAppMessage[] {
  const parsed = webhookPayloadSchema.safeParse(payload);
  if (!parsed.success || !parsed.data.entry) return [];

  const out: ParsedWhatsAppMessage[] = [];
  for (const entry of parsed.data.entry) {
    for (const change of entry.changes ?? []) {
      const value = change.value;
      if (!value?.messages) continue;
      const contactNames = new Map<string, string>();
      for (const c of value.contacts ?? []) {
        if (c.wa_id && c.profile?.name) contactNames.set(c.wa_id, c.profile.name.slice(0, 80));
      }

      for (const msg of value.messages) {
        if (!msg.from || !msg.id) continue;
        const from = msg.from.replace(/[^\d]/g, '').slice(0, 20);
        if (!from) continue;
        const profileName = contactNames.get(msg.from) || 'WhatsApp Visitor';

        if (msg.type === 'text' && msg.text?.body?.trim()) {
          out.push({
            id: msg.id,
            from,
            profileName,
            type: 'text',
            text: msg.text.body.trim().slice(0, 1200),
          });
        } else if (msg.type === 'audio' && msg.audio?.id) {
          out.push({
            id: msg.id,
            from,
            profileName,
            type: 'audio',
            mediaId: msg.audio.id,
            mimeType: msg.audio.mime_type || 'audio/ogg',
          });
        } else if (msg.type === 'image' && msg.image?.id) {
          out.push({
            id: msg.id,
            from,
            profileName,
            type: 'image',
            mediaId: msg.image.id,
            mimeType: msg.image.mime_type || 'image/jpeg',
            text: msg.image.caption?.trim().slice(0, 300),
          });
        } else {
          out.push({ id: msg.id, from, profileName, type: 'other' });
        }
      }
    }
  }
  return out.slice(0, 5);
}

export async function sendWhatsAppText(to: string, body: string): Promise<boolean> {
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim() || '';
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN?.trim() || '';
  if (!phoneId || !accessToken) return false;

  try {
    const res = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${phoneId}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to,
        type: 'text',
        text: { body: body.slice(0, MAX_TEXT_CHARS) },
      }),
      signal: AbortSignal.timeout(10_000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

async function readStreamCapped(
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
    if (total === 0) return null;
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

export async function downloadWhatsAppMedia(
  mediaId: string
): Promise<{ ok: true; bytes: Uint8Array; mimeType: string } | { ok: false; reason: string }> {
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN?.trim() || '';
  if (!accessToken || !/^[a-zA-Z0-9_-]{4,80}$/.test(mediaId)) {
    return { ok: false, reason: 'media_unavailable' };
  }

  try {
    const metaRes = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${mediaId}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(8_000),
    });
    if (!metaRes.ok) return { ok: false, reason: 'meta_lookup_failed' };

    const meta = (await metaRes.json().catch(() => null)) as {
      url?: string;
      mime_type?: string;
      file_size?: number;
    } | null;

    if (!meta?.url || !isAllowedMetaMediaUrl(meta.url)) {
      return { ok: false, reason: 'unsafe_media_url' };
    }
    if (typeof meta.file_size === 'number' && meta.file_size > MAX_MEDIA_BYTES) {
      return { ok: false, reason: 'file_too_large' };
    }

    let currentUrl = meta.url;
    let fileRes: Response | null = null;

    for (let hop = 0; hop <= MAX_MEDIA_REDIRECTS; hop++) {
      if (!isAllowedMetaMediaUrl(currentUrl)) {
        return { ok: false, reason: 'unsafe_media_url' };
      }
      const res = await fetch(currentUrl, {
        headers: { Authorization: `Bearer ${accessToken}` },
        redirect: 'manual',
        signal: AbortSignal.timeout(12_000),
      });
      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get('location');
        await res.body?.cancel().catch(() => {});
        if (!location || hop === MAX_MEDIA_REDIRECTS) {
          return { ok: false, reason: 'unsafe_redirect' };
        }
        try {
          currentUrl = new URL(location, currentUrl).toString();
        } catch {
          return { ok: false, reason: 'unsafe_redirect' };
        }
        continue;
      }
      fileRes = res;
      break;
    }

    if (!fileRes || !fileRes.ok || !fileRes.body) {
      return { ok: false, reason: 'download_failed' };
    }

    const declaredSize = Number(fileRes.headers.get('content-length') || 0);
    if (Number.isFinite(declaredSize) && declaredSize > MAX_MEDIA_BYTES) {
      await fileRes.body.cancel().catch(() => {});
      return { ok: false, reason: 'file_too_large' };
    }

    const bytes = await readStreamCapped(fileRes.body, MAX_MEDIA_BYTES);
    if (!bytes) {
      return { ok: false, reason: 'file_too_large' };
    }

    return {
      ok: true,
      bytes,
      mimeType: meta.mime_type || fileRes.headers.get('content-type') || 'application/octet-stream',
    };
  } catch {
    return { ok: false, reason: 'download_timeout' };
  }
}
