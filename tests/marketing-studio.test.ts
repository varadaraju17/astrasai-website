import { describe, expect, it } from 'vitest';
import { POSTER_SIZES, POSTER_THEMES, marketingRequestSchema } from '@/lib/marketing/schemas';
import { buildInstantMarketingKit } from '@/lib/marketing/templates';

describe('Creative & Marketing Studio', () => {
  it('validates marketing request payloads and enforces consent', () => {
    const ok = marketingRequestSchema.safeParse({
      mode: 'calendar',
      businessName: 'Aura Dental',
      offer: 'Free smile checkup for new patients',
      days: 14,
      consent: true,
    });
    expect(ok.success).toBe(true);

    const noConsent = marketingRequestSchema.safeParse({
      mode: 'campaign',
      businessName: 'Aura Dental',
      offer: 'Teeth whitening offer',
    });
    expect(noConsent.success).toBe(false);
  });

  it('builds instant calendars, funnels, ad copy, and poster seeds without AI', () => {
    const cal = buildInstantMarketingKit({
      mode: 'calendar',
      businessName: 'Aura Dental',
      offer: '20% off cleaning',
      audience: 'Families in Bengaluru',
      platform: 'Instagram & Meta Ads',
      goal: 'leads',
      days: 30,
    });
    expect(cal.sections[0].table?.rows.length).toBe(30);
    expect(cal.posterSeeds.length).toBe(3);

    const funnel = buildInstantMarketingKit({
      mode: 'funnel',
      businessName: 'Aura Dental',
      offer: '20% off cleaning',
      audience: 'Families',
      platform: 'Instagram',
      goal: 'sales',
      days: 7,
    });
    expect(funnel.sections[0].table?.rows.length).toBe(4);
  });

  it('defines Instagram, Feed Ad, Story, and Banner sizes plus themes', () => {
    expect(POSTER_SIZES.map((s) => s.ratio)).toEqual(['1:1', '4:5', '9:16', '16:9']);
    expect(POSTER_THEMES.length).toBeGreaterThanOrEqual(5);
  });
});
