export type ImageAspectId = '1:1' | '4:5' | '9:16' | '16:9';

export type ImageStyleId =
  | 'auto'
  | 'logo'
  | 'poster'
  | 'photorealistic'
  | 'studio_product'
  | 'cinematic'
  | '3d_render'
  | 'editorial'
  | 'illustration'
  | 'minimal_bg';

export interface ImageAspectPreset {
  id: ImageAspectId;
  label: string;
  useCase: string;
  width: number;
  height: number;
}

export const IMAGE_ASPECT_PRESETS: ImageAspectPreset[] = [
  { id: '1:1', label: '1:1 Square', useCase: 'Logo / Post', width: 1024, height: 1024 },
  { id: '4:5', label: '4:5 Portrait', useCase: 'Feed Ad', width: 832, height: 1024 },
  { id: '9:16', label: '9:16 Vertical', useCase: 'Story / Reel', width: 576, height: 1024 },
  { id: '16:9', label: '16:9 Wide', useCase: 'Banner / Hero', width: 1024, height: 576 },
];

export interface ImageStylePreset {
  id: ImageStyleId;
  label: string;
  suffix: string;
}

export const IMAGE_STYLE_PRESETS: ImageStylePreset[] = [
  {
    id: 'auto',
    label: 'Auto (Smart)',
    suffix:
      'high-craft professional visual design, crisp balanced composition, rich detail, studio quality',
  },
  {
    id: 'logo',
    label: 'Logo & Brand Mark',
    suffix:
      'flat minimalist vector logo design, bold geometric icon mark, clean balanced symmetry, crisp modern sans-serif typography, centered on a solid uncluttered dark background, brand identity agency portfolio quality, no pedestal, no mockup room, no clutter',
  },
  {
    id: 'poster',
    label: 'Ad / Poster',
    suffix:
      'high-converting commercial graphic poster design, striking focal visual, bold modern typography hierarchy, clean negative space, magazine-grade color harmony, agency campaign finish',
  },
  {
    id: 'photorealistic',
    label: 'Photorealistic',
    suffix:
      'ultra-realistic editorial photography, sharp focus, natural diffused lighting, DSLR 50mm lens, authentic textures, no watermark',
  },
  {
    id: 'studio_product',
    label: 'Product Photo',
    suffix:
      'commercial studio product photography on sleek pedestal, rim lighting, subtle reflections, clean composition, no text',
  },
  {
    id: 'cinematic',
    label: 'Cinematic',
    suffix:
      'cinematic atmospheric lighting, rich depth of field, high-contrast film color grading, dramatic composition, no watermark',
  },
  {
    id: '3d_render',
    label: '3D Glass',
    suffix:
      'modern 3D isometric glassmorphism render, obsidian and sapphire accents, soft ambient occlusion, studio lighting, no text',
  },
  {
    id: 'editorial',
    label: 'Editorial',
    suffix:
      'luxury magazine editorial aesthetic, clean negative space, balanced framing, refined tones, no watermark',
  },
  {
    id: 'illustration',
    label: 'Illustration',
    suffix:
      'clean modern vector editorial illustration, cohesive color palette, crisp shapes, subtle grain texture',
  },
  {
    id: 'minimal_bg',
    label: 'Poster Backdrop',
    suffix:
      'minimal uncluttered commercial background suitable for typography overlay, smooth lighting gradient, high contrast, no text',
  },
];

export const IMAGE_STARTER_PROMPTS = [
  {
    title: 'Minimal Brand Mark',
    prompt:
      'Minimalist geometric emblem for a botanical skincare brand called "Verda Studio" on a deep slate background, clean balanced symmetry',
    aspect: '1:1' as ImageAspectId,
    style: 'logo' as ImageStyleId,
  },
  {
    title: 'Boutique Architecture',
    prompt:
      'Sunlit Scandinavian architectural courtyard with travertine stone walls, olive trees, and soft morning shadows',
    aspect: '4:5' as ImageAspectId,
    style: 'photorealistic' as ImageStyleId,
  },
  {
    title: 'Coffee Brand Product',
    prompt:
      'Matte black artisan coffee bag on dark volcanic stone with warm golden rim lighting and scattered coffee beans',
    aspect: '1:1' as ImageAspectId,
    style: 'studio_product' as ImageStyleId,
  },
  {
    title: 'Text-Free Ad Backdrop',
    prompt:
      'Smooth deep teal and porcelain silk abstract gradient backdrop with soft studio rim lighting, clean negative space, no text',
    aspect: '4:5' as ImageAspectId,
    style: 'minimal_bg' as ImageStyleId,
  },
];

export const PENDING_POSTER_BG_KEY = 'astras:pending-poster-bg';

/**
 * Automatically detects whether the user asked for a logo, poster/ad, product shot,
 * or general visual when style is set to 'auto'. Always respects explicit user choices.
 */
export function resolveEffectiveStyle(
  rawPrompt: string,
  requestedStyle: ImageStyleId
): ImageStyleId {
  if (requestedStyle !== 'auto') {
    return requestedStyle;
  }

  if (/\b(?:logo|wordmark|emblem|monogram|app\s+icon|brand\s+mark)\b/i.test(rawPrompt)) {
    return 'logo';
  }
  if (
    /\b(?:poster|flyer|banner|thumbnail|ad\s+creative|instagram\s+post|social\s+post|brochure|sale\s+card)\b/i.test(
      rawPrompt
    )
  ) {
    return 'poster';
  }
  if (/\b(?:product|bottle|bag|pouch|box|packaging|watch|perfume|shoe|mug)\b/i.test(rawPrompt)) {
    return 'studio_product';
  }
  if (/\b(?:illustration|cartoon|vector\s+art|sketch|icon\s+set|drawing)\b/i.test(rawPrompt)) {
    return 'illustration';
  }
  if (/\b(?:backdrop|background|wallpaper|gradient)\b/i.test(rawPrompt)) {
    return 'minimal_bg';
  }
  return 'photorealistic';
}
