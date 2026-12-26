import { z } from 'zod';

export const marketingModeSchema = z.enum(['campaign', 'funnel', 'ad_copy', 'calendar']);

export type MarketingMode = z.infer<typeof marketingModeSchema>;

export const marketingRequestSchema = z.object({
  mode: marketingModeSchema,
  businessName: z.string().trim().min(1).max(80),
  offer: z.string().trim().min(2).max(300),
  audience: z.string().trim().max(180).optional().default('Small & medium business owners'),
  platform: z.string().trim().max(60).optional().default('Instagram & Meta Ads'),
  goal: z.enum(['leads', 'sales', 'awareness']).optional().default('leads'),
  days: z
    .union([z.literal(7), z.literal(14), z.literal(30)])
    .optional()
    .default(7),
  websiteUrl: z.string().trim().max(300).optional().default(''),
  consent: z.literal(true),
});

export type MarketingRequest = z.infer<typeof marketingRequestSchema>;

export interface CampaignKitResult {
  positioning: string;
  personas: string[];
  valueProps: string[];
  hooks: Array<{ headline: string; subtext: string; cta: string }>;
  nextSteps: string[];
}

export interface ContentCalendarRow {
  day: number;
  platform: string;
  format: string;
  hook: string;
  caption: string;
  cta: string;
  visualBrief: string;
}

export interface MarketingResponse {
  mode: MarketingMode;
  title: string;
  summary: string;
  sections: Array<{
    heading: string;
    paragraphs: string[];
    bullets: string[];
    table?: { headers: string[]; rows: string[][] };
  }>;
  posterSeeds: Array<{ badge: string; headline: string; subheadline: string; cta: string }>;
}

export const marketingResponseSchema = z.object({
  mode: marketingModeSchema,
  title: z.string().trim().min(1).max(160),
  summary: z.string().trim().min(1).max(600),
  sections: z
    .array(
      z.object({
        heading: z.string().trim().min(1).max(160),
        paragraphs: z.array(z.string().max(1500)).max(20).default([]),
        bullets: z.array(z.string().max(500)).max(30).default([]),
        table: z
          .object({
            headers: z.array(z.string().max(120)).min(1).max(12),
            rows: z.array(z.array(z.string().max(500)).max(12)).max(60),
          })
          .optional(),
      })
    )
    .min(1)
    .max(20),
  posterSeeds: z
    .array(
      z.object({
        badge: z.string().max(60),
        headline: z.string().max(120),
        subheadline: z.string().max(260),
        cta: z.string().max(60),
      })
    )
    .min(1)
    .max(10)
    .default([]),
});

export type PosterSizeId = 'insta_square' | 'insta_feed' | 'story_reel' | 'banner_wide';

export interface PosterSizePreset {
  id: PosterSizeId;
  label: string;
  ratio: string;
  width: number;
  height: number;
}

export const POSTER_SIZES: PosterSizePreset[] = [
  { id: 'insta_square', label: 'Instagram Post', ratio: '1:1', width: 1080, height: 1080 },
  { id: 'insta_feed', label: 'Feed Ad / Carousel', ratio: '4:5', width: 1080, height: 1350 },
  { id: 'story_reel', label: 'Story / Reel Cover', ratio: '9:16', width: 1080, height: 1920 },
  { id: 'banner_wide', label: 'Web / YouTube Banner', ratio: '16:9', width: 1280, height: 720 },
];

export interface PosterThemePreset {
  id: string;
  name: string;
  bgStart: string;
  bgEnd: string;
  glow: string;
  ink: string;
  muted: string;
  accent: string;
  ctaText: string;
}

export const POSTER_THEMES: PosterThemePreset[] = [
  {
    id: 'obsidian-sapphire',
    name: 'Obsidian Sapphire',
    bgStart: '#05070E',
    bgEnd: '#0F1A38',
    glow: '#3B82F6',
    ink: '#F8FAFC',
    muted: '#CBD5E1',
    accent: '#3B82F6',
    ctaText: '#FFFFFF',
  },
  {
    id: 'emerald-trust',
    name: 'Emerald Growth',
    bgStart: '#041210',
    bgEnd: '#0B2F28',
    glow: '#10B981',
    ink: '#F8FAFC',
    muted: '#D1FAE5',
    accent: '#10B981',
    ctaText: '#041210',
  },
  {
    id: 'sunset-campaign',
    name: 'Electric Sunset',
    bgStart: '#180B1C',
    bgEnd: '#3B112B',
    glow: '#F97316',
    ink: '#FFF7ED',
    muted: '#FED7AA',
    accent: '#F97316',
    ctaText: '#FFFFFF',
  },
  {
    id: 'luxury-gold',
    name: 'Executive Gold',
    bgStart: '#0B0A08',
    bgEnd: '#241C0F',
    glow: '#EAB308',
    ink: '#FEFCE8',
    muted: '#E7E5E4',
    accent: '#EAB308',
    ctaText: '#0B0A08',
  },
  {
    id: 'clean-editorial',
    name: 'Minimal Light',
    bgStart: '#F8FAFC',
    bgEnd: '#E2E8F0',
    glow: '#2563EB',
    ink: '#0F172A',
    muted: '#475569',
    accent: '#2563EB',
    ctaText: '#FFFFFF',
  },
];
