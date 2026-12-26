import { describe, expect, it } from 'vitest';
import {
  IMAGE_ASPECT_PRESETS,
  IMAGE_STARTER_PROMPTS,
  IMAGE_STYLE_PRESETS,
  resolveEffectiveStyle,
} from '@/lib/marketing/imagePresets';

describe('AI Image Studio presets', () => {
  it('defines valid multiple-of-64 dimensions for all 4 social aspect ratios', () => {
    expect(IMAGE_ASPECT_PRESETS.map((a) => a.id)).toEqual(['1:1', '4:5', '9:16', '16:9']);
    for (const preset of IMAGE_ASPECT_PRESETS) {
      expect(preset.width % 64).toBe(0);
      expect(preset.height % 64).toBe(0);
      expect(preset.width).toBeGreaterThanOrEqual(512);
      expect(preset.height).toBeGreaterThanOrEqual(512);
    }
  });

  it('auto-detects logo, poster, product, and illustration intents without sabotaging text', () => {
    expect(IMAGE_STYLE_PRESETS.length).toBeGreaterThanOrEqual(8);
    expect(IMAGE_STARTER_PROMPTS.length).toBeGreaterThanOrEqual(4);
    expect(resolveEffectiveStyle('create a logo for my company called "Astras AI"', 'auto')).toBe(
      'logo'
    );
    // Explicit non-auto style selections are respected without silent override
    expect(resolveEffectiveStyle('create a logo for Astras AI', 'studio_product')).toBe(
      'studio_product'
    );
    expect(resolveEffectiveStyle('Instagram sale poster FLAT 30% OFF', 'auto')).toBe('poster');
    expect(resolveEffectiveStyle('matte black coffee pouch product photo', 'auto')).toBe(
      'studio_product'
    );
    expect(IMAGE_STYLE_PRESETS.find((s) => s.id === 'logo')?.suffix).not.toContain('no text');
  });
});
