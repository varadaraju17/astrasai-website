export interface ColorPreset {
  name: string;
  primary: string;
  accent: string;
}

export const COLOR_PRESETS: ColorPreset[] = [
  { name: 'Ocean', primary: '#2563eb', accent: '#06b6d4' },
  { name: 'Emerald', primary: '#059669', accent: '#10b981' },
  { name: 'Royal', primary: '#4f46e5', accent: '#a855f7' },
  { name: 'Slate', primary: '#334155', accent: '#38bdf8' },
  { name: 'Amber', primary: '#d97706', accent: '#f59e0b' },
  { name: 'Crimson', primary: '#dc2626', accent: '#fb7185' },
];

export function slugify(value: string): string {
  const cleaned = value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return cleaned || 'website';
}

export function getContrastTextColor(hex: string): string {
  const match = /^#([0-9a-fA-F]{6})$/.exec(hex);
  if (!match) return '#ffffff';
  const r = parseInt(match[1].slice(0, 2), 16);
  const g = parseInt(match[1].slice(2, 4), 16);
  const b = parseInt(match[1].slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62 ? '#05070e' : '#ffffff';
}
