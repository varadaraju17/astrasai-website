import type { PosterSizePreset, PosterThemePreset } from '@/lib/marketing/schemas';

export interface PosterConfig {
  size: PosterSizePreset;
  theme: PosterThemePreset;
  brandName: string;
  badge: string;
  headline: string;
  subheadline: string;
  cta: string;
  footer: string;
  customAccent?: string;
  bgImage?: HTMLImageElement | null;
  logoImage?: HTMLImageElement | null;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      if (lines.length >= maxLines) return lines;
      current = words[i];
    }
  }
  lines.push(current);
  return lines.slice(0, maxLines);
}

/**
 * Pure HTML5 Canvas poster & ad creative renderer (100% browser-side, zero API cost).
 * Exports crisp high-resolution PNGs for Instagram posts, feed ads, Stories, and banners.
 */
export function renderPosterCanvas(canvas: HTMLCanvasElement, config: PosterConfig): void {
  const { width, height } = config.size;
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const { theme } = config;
  const accent = config.customAccent || theme.accent;
  const isWide = width > height;
  const pad = Math.round(Math.min(width, height) * 0.085);

  // 1) Base gradient
  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, theme.bgStart);
  grad.addColorStop(1, theme.bgEnd);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // 2) Optional AI / uploaded background photo with dark scrim for legibility
  if (config.bgImage) {
    const imgRatio = config.bgImage.width / config.bgImage.height;
    const canvasRatio = width / height;
    let drawW = width;
    let drawH = height;
    let offsetX = 0;
    let offsetY = 0;
    if (imgRatio > canvasRatio) {
      drawW = height * imgRatio;
      offsetX = -(drawW - width) / 2;
    } else {
      drawH = width / imgRatio;
      offsetY = -(drawH - height) / 2;
    }
    ctx.drawImage(config.bgImage, offsetX, offsetY, drawW, drawH);

    const scrim = ctx.createLinearGradient(0, 0, 0, height);
    scrim.addColorStop(0, 'rgba(5, 7, 14, 0.55)');
    scrim.addColorStop(0.55, 'rgba(5, 7, 14, 0.68)');
    scrim.addColorStop(1, 'rgba(5, 7, 14, 0.85)');
    ctx.fillStyle = scrim;
    ctx.fillRect(0, 0, width, height);
  } else {
    // Soft ambient radial glow
    const glow = ctx.createRadialGradient(
      width * 0.82,
      height * 0.18,
      20,
      width * 0.82,
      height * 0.18,
      Math.max(width, height) * 0.72
    );
    glow.addColorStop(0, `${accent}55`);
    glow.addColorStop(1, `${accent}00`);
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);

    // Subtle geometric accent ring
    ctx.strokeStyle = `${accent}28`;
    ctx.lineWidth = Math.max(2, Math.round(width * 0.0025));
    ctx.beginPath();
    ctx.arc(width * 0.9, height * 0.85, Math.min(width, height) * 0.34, 0, Math.PI * 2);
    ctx.stroke();

    // Fine top accent bar
    ctx.fillStyle = accent;
    ctx.fillRect(0, 0, width, Math.max(8, Math.round(height * 0.008)));
  }

  // 3) Subtle framed border
  const inset = Math.round(pad * 0.45);
  ctx.strokeStyle =
    theme.id === 'clean-editorial' ? 'rgba(15,23,42,0.1)' : 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, inset, inset, width - inset * 2, height - inset * 2, 28);
  ctx.stroke();

  // 4) Header row: Logo + Brand Name
  let cursorY = pad + 10;
  let brandX = pad;
  if (config.logoImage) {
    const logoSize = isWide ? 56 : 72;
    ctx.save();
    drawRoundedRect(ctx, pad, cursorY, logoSize, logoSize, 16);
    ctx.clip();
    ctx.drawImage(config.logoImage, pad, cursorY, logoSize, logoSize);
    ctx.restore();
    brandX = pad + logoSize + 20;
  }

  const brandFontSize = isWide ? 28 : 34;
  ctx.font = `700 ${brandFontSize}px Inter, -apple-system, BlinkMacSystemFont, sans-serif`;
  ctx.fillStyle = config.bgImage ? '#F8FAFC' : theme.ink;
  ctx.textBaseline = 'middle';
  ctx.fillText(
    config.brandName || 'Your Brand',
    brandX,
    cursorY + (config.logoImage ? (isWide ? 28 : 36) : 18)
  );

  cursorY += config.logoImage ? (isWide ? 86 : 112) : isWide ? 62 : 76;

  // 5) Offer / Category Badge
  const badgeText = (config.badge || '').trim().toUpperCase();
  if (badgeText) {
    const badgeFontSize = isWide ? 18 : 22;
    ctx.font = `700 ${badgeFontSize}px Inter, -apple-system, BlinkMacSystemFont, sans-serif`;
    const tw = ctx.measureText(badgeText).width;
    const bw = tw + 38;
    const bh = badgeFontSize + 24;
    ctx.fillStyle = `${accent}29`;
    ctx.strokeStyle = `${accent}99`;
    ctx.lineWidth = 2;
    drawRoundedRect(ctx, pad, cursorY, bw, bh, bh / 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = config.bgImage
      ? '#F8FAFC'
      : theme.id === 'clean-editorial'
        ? accent
        : '#F8FAFC';
    ctx.textBaseline = 'middle';
    ctx.fillText(badgeText, pad + 19, cursorY + bh / 2 + 1);
    cursorY += bh + (isWide ? 28 : 44);
  }

  // 6) Headline
  const maxTextW = width - pad * 2;
  const headlineSize = isWide ? 64 : height > 1500 ? 86 : 78;
  ctx.font = `800 ${headlineSize}px Inter, -apple-system, BlinkMacSystemFont, sans-serif`;
  ctx.fillStyle = config.bgImage ? '#FFFFFF' : theme.ink;
  ctx.textBaseline = 'top';
  const headlineLines = wrapLines(ctx, config.headline || 'Grow Smarter Today', maxTextW, 4);
  const headlineLH = Math.round(headlineSize * 1.08);
  for (const line of headlineLines) {
    ctx.fillText(line, pad, cursorY);
    cursorY += headlineLH;
  }

  cursorY += isWide ? 18 : 30;

  // 7) Subheadline
  const subSize = isWide ? 26 : height > 1500 ? 34 : 30;
  ctx.font = `400 ${subSize}px Inter, -apple-system, BlinkMacSystemFont, sans-serif`;
  ctx.fillStyle = config.bgImage ? '#E2E8F0' : theme.muted;
  const subLines = wrapLines(ctx, config.subheadline || '', maxTextW * 0.92, 3);
  const subLH = Math.round(subSize * 1.4);
  for (const line of subLines) {
    ctx.fillText(line, pad, cursorY);
    cursorY += subLH;
  }

  // 8) Footer anchor: CTA Button + Handle/URL
  const footerY = height - pad - 18;
  if (config.footer.trim()) {
    const fSize = isWide ? 22 : 26;
    ctx.font = `600 ${fSize}px Inter, -apple-system, BlinkMacSystemFont, sans-serif`;
    ctx.fillStyle = config.bgImage ? '#CBD5E1' : theme.muted;
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(config.footer.trim(), pad, footerY);
  }

  const ctaText = config.cta.trim();
  if (ctaText) {
    const cSize = isWide ? 24 : 30;
    ctx.font = `700 ${cSize}px Inter, -apple-system, BlinkMacSystemFont, sans-serif`;
    const cw = ctx.measureText(ctaText).width + 64;
    const ch = cSize + 36;
    const ctaY = footerY - (config.footer.trim() ? ch + 38 : ch - 8);
    ctx.fillStyle = accent;
    drawRoundedRect(ctx, pad, Math.max(cursorY + 24, ctaY), cw, ch, 18);
    ctx.fill();
    ctx.fillStyle = theme.ctaText;
    ctx.textBaseline = 'middle';
    ctx.fillText(ctaText, pad + 32, Math.max(cursorY + 24, ctaY) + ch / 2 + 1);
  }
}
