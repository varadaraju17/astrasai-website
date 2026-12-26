import { describe, expect, it } from 'vitest';
import { isAllowedMetaMediaUrl, parseWhatsAppWebhookMessages } from '@/lib/whatsapp/client';
import { buildWelcomeMenu, parseDemoCommand } from '@/lib/whatsapp/handlers';

describe('WhatsApp Cloud API handlers', () => {
  it('parses text, audio, and image webhook messages while ignoring status updates', () => {
    const payload = {
      entry: [
        {
          changes: [
            {
              value: {
                contacts: [{ wa_id: '919999999999', profile: { name: 'Ravi Kumar' } }],
                messages: [
                  { id: 'm1', from: '919999999999', type: 'text', text: { body: 'Hi' } },
                  {
                    id: 'm2',
                    from: '919999999999',
                    type: 'audio',
                    audio: { id: 'aud1', mime_type: 'audio/ogg' },
                  },
                  {
                    id: 'm3',
                    from: '919999999999',
                    type: 'image',
                    image: { id: 'img1', mime_type: 'image/jpeg' },
                  },
                ],
              },
            },
            {
              value: {
                statuses: [{ id: 's1', status: 'delivered' }],
              },
            },
          ],
        },
      ],
    };

    const msgs = parseWhatsAppWebhookMessages(payload);
    expect(msgs.length).toBe(3);
    expect(msgs[0]).toMatchObject({ type: 'text', text: 'Hi', profileName: 'Ravi Kumar' });
    expect(msgs[1]).toMatchObject({ type: 'audio', mediaId: 'aud1' });
    expect(msgs[2]).toMatchObject({ type: 'image', mediaId: 'img1' });
  });

  it('enforces strict HTTPS Meta host allowlist for media downloads', () => {
    expect(
      isAllowedMetaMediaUrl('https://lookaside.fbsbx.com/whatsapp_business/attachments/?mid=123')
    ).toBe(true);
    expect(isAllowedMetaMediaUrl('https://scontent.whatsapp.net/v/t61.123')).toBe(true);
    expect(isAllowedMetaMediaUrl('http://lookaside.fbsbx.com/file')).toBe(false);
    expect(isAllowedMetaMediaUrl('https://evil.example.com/fbsbx.com')).toBe(false);
    expect(isAllowedMetaMediaUrl('http://169.254.169.254/latest/meta-data')).toBe(false);
  });

  it('parses demo commands and builds concise welcome menu', () => {
    expect(parseDemoCommand('demo Aura Dental https://auradental.in')).toEqual({
      businessName: 'Aura Dental',
      url: 'https://auradental.in',
    });
    expect(parseDemoCommand('website My Bakery')).toEqual({
      businessName: 'My Bakery',
      url: undefined,
    });
    expect(parseDemoCommand('what is pricing?')).toBeNull();
    expect(buildWelcomeMenu('Ravi Kumar')).toContain('Hi Ravi!');
  });
});
