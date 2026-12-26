import type { MarketingMode, MarketingResponse } from '@/lib/marketing/schemas';

export function buildInstantMarketingKit(params: {
  mode: MarketingMode;
  businessName: string;
  offer: string;
  audience: string;
  platform: string;
  goal: 'leads' | 'sales' | 'awareness';
  days: 7 | 14 | 30;
}): MarketingResponse {
  const { mode, businessName, offer, audience, platform, goal, days } = params;
  const ctaVerb =
    goal === 'sales' ? 'Shop Now' : goal === 'awareness' ? 'Learn More' : 'Book a Free Call';

  const posterSeeds = [
    {
      badge: 'LIMITED OFFER',
      headline: `Upgrade With ${businessName}`,
      subheadline: offer.slice(0, 110),
      cta: ctaVerb,
    },
    {
      badge: `FOR ${audience.slice(0, 22).toUpperCase()}`,
      headline: 'Built for Faster Results',
      subheadline: `Discover how ${businessName} helps you save time and grow with confidence.`,
      cta: 'Get Started',
    },
    {
      badge: 'FEATURED',
      headline: 'Ready to Scale?',
      subheadline: `${offer.slice(0, 95)} — available now.`,
      cta: ctaVerb,
    },
  ];

  if (mode === 'calendar') {
    const pillars = [
      ['Educational Carousel', '3 quick mistakes to avoid'],
      ['Customer Proof', 'Before vs. after outcome spotlight'],
      ['Reel / Short', 'Behind the scenes in 30 seconds'],
      ['Offer Spotlight', `Direct spotlight on ${offer.slice(0, 45)}`],
      ['Myth vs. Fact', 'Clearing the #1 buyer hesitation'],
      ['Checklist Post', 'Saveable action guide for your audience'],
      ['FAQ & CTA', 'Answering top questions + clear next step'],
    ];
    const rows = Array.from({ length: days }, (_, idx) => {
      const [format, hook] = pillars[idx % pillars.length];
      return [
        `Day ${idx + 1}`,
        platform,
        format,
        `${hook} — ${businessName}`,
        `${offer}. Built specifically for ${audience}.`,
        ctaVerb,
      ];
    });
    return {
      mode,
      title: `${businessName} — ${days}-Day Content Calendar`,
      summary: `Ready-to-execute ${days}-day posting plan tailored for ${platform} (${goal} goal).`,
      sections: [
        {
          heading: 'Posting Schedule',
          paragraphs: [
            `Rotate educational, proof-led, and direct-offer posts consistently across ${platform} to keep engagement high while driving ${goal}.`,
          ],
          bullets: [
            `Target Audience: ${audience}`,
            `Core Offer: ${offer}`,
            'Recommended Cadence: 1 post/day + 2–3 Stories reinforcing the CTA',
          ],
          table: {
            headers: ['Day', 'Platform', 'Format', 'Hook', 'Caption Angle', 'CTA'],
            rows,
          },
        },
      ],
      posterSeeds,
    };
  }

  if (mode === 'ad_copy') {
    return {
      mode,
      title: `${businessName} — Ad Copy & Hook Lab`,
      summary: `High-converting headline variations and A/B test angles for ${platform}.`,
      sections: [
        {
          heading: 'Ad Variations Matrix',
          paragraphs: [
            `Run all 3 angles simultaneously for 5–7 days, pause the lowest click-through variant, and scale the winner.`,
          ],
          bullets: [`Primary Objective: ${goal.toUpperCase()}`, `Audience Focus: ${audience}`],
          table: {
            headers: ['Angle', 'Headline', 'Primary Copy', 'CTA'],
            rows: [
              [
                'Direct Outcome',
                `${businessName}: Smarter Results`,
                `Looking to level up? ${offer}. Built for ${audience}.`,
                ctaVerb,
              ],
              [
                'Pain Relief',
                'Stop Wasting Time & Budget',
                `Switch to ${businessName} and get a clear path forward with ${offer}.`,
                'See How It Works',
              ],
              [
                'Social Proof',
                `Trusted by Growing Teams`,
                `Join ${audience} choosing ${businessName} for reliable delivery.`,
                ctaVerb,
              ],
            ],
          },
        },
      ],
      posterSeeds,
    };
  }

  if (mode === 'funnel') {
    return {
      mode,
      title: `${businessName} — Conversion Funnel Plan`,
      summary: `Full awareness-to-conversion funnel optimized for ${goal}.`,
      sections: [
        {
          heading: 'Stage-by-Stage Funnel',
          paragraphs: [
            `Guide ${audience} from first impression on ${platform} straight into a booked inquiry or purchase.`,
          ],
          bullets: [],
          table: {
            headers: ['Stage', 'Channel', 'Message / Asset', 'Conversion Action'],
            rows: [
              [
                '1. Awareness',
                platform,
                'Hook Reel + branded poster addressing the #1 pain point',
                'Click profile or ad',
              ],
              [
                '2. Consideration',
                'Landing Page / DM',
                `Clear breakdown of ${offer} + FAQs`,
                'Download checklist or chat',
              ],
              [
                '3. Conversion',
                'WhatsApp / Form',
                'Fast quote, demo link, or limited-time starter offer',
                ctaVerb,
              ],
              [
                '4. Retention',
                'Follow-Up',
                '24-hour reminder + referral / upsell check-in',
                'Repeat order / review',
              ],
            ],
          },
        },
      ],
      posterSeeds,
    };
  }

  return {
    mode: 'campaign',
    title: `${businessName} — Campaign Launch Kit`,
    summary: `Positioning, messaging angles, and launch actions tailored for ${audience}.`,
    sections: [
      {
        heading: 'Executive Positioning',
        paragraphs: [
          `${businessName} delivers ${offer} tailored specifically for ${audience} on ${platform}.`,
        ],
        bullets: [
          `Primary Goal: Drive qualified ${goal}`,
          'Lead with one clear outcome in the first line of every creative',
          'Pair each post with a matching branded poster and one direct CTA',
        ],
      },
      {
        heading: 'Recommended Launch Checklist',
        paragraphs: ['Execute these steps in week one to build fast momentum:'],
        bullets: [
          'Generate 3 branded posters in the Poster Designer tab using the angles below',
          'Launch 2–3 ad variants to test direct outcome vs. problem-solution hooks',
          'Route clicks to a focused landing page or WhatsApp inquiry flow',
        ],
      },
    ],
    posterSeeds,
  };
}
