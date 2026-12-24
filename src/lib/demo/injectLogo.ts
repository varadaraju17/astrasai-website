const SAFE_LOGO_DATA_URL_RE = /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
const MAX_LOGO_DATA_URL_LEN = 120_000;

function escapeAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function isValidLogoDataUrl(value: string | null | undefined): value is string {
  if (!value) return false;
  return value.length <= MAX_LOGO_DATA_URL_LEN && SAFE_LOGO_DATA_URL_RE.test(value);
}

/**
 * Strips any previously injected Astras brand logo tag so updates and removals
 * are idempotent without regenerating the preview.
 */
export function stripInjectedLogo(html: string): string {
  return html.replace(/<img\b[^>]*\bdata-astras-logo="true"[^>]*\/?>/gi, '');
}

/**
 * Safely injects a validated raster data-URI logo into the preview's header/nav
 * brand slot. Falls back cleanly if the markup has no matching container.
 */
export function applyLogoToHtml(
  rawHtml: string,
  logoDataUrl: string | null | undefined,
  businessName: string
): string {
  if (!rawHtml) return rawHtml;
  const cleaned = stripInjectedLogo(rawHtml);
  if (!isValidLogoDataUrl(logoDataUrl)) return cleaned;

  const alt = escapeAttr(`${businessName.trim() || 'Brand'} logo`);
  const logoTag = `<img data-astras-logo="true" src="${logoDataUrl}" alt="${alt}" style="height:36px;width:auto;max-width:140px;object-fit:contain;display:inline-block;flex-shrink:0;border-radius:6px;margin-right:10px;vertical-align:middle;" />`;

  // Prefer the first <a> inside <header> (brand link)
  const headerAnchorRe = /(<header\b[\s\S]*?<a\b[^>]*>)/i;
  if (headerAnchorRe.test(cleaned)) {
    return cleaned.replace(headerAnchorRe, `$1${logoTag}`);
  }

  // Fallback: first <a> inside <nav>
  const navAnchorRe = /(<nav\b[\s\S]*?<a\b[^>]*>)/i;
  if (navAnchorRe.test(cleaned)) {
    return cleaned.replace(navAnchorRe, `$1${logoTag}`);
  }

  // Fallback: right after <header> or <nav> opening tag
  const headerOpenRe = /(<header\b[^>]*>)/i;
  if (headerOpenRe.test(cleaned)) {
    return cleaned.replace(headerOpenRe, `$1${logoTag}`);
  }

  const navOpenRe = /(<nav\b[^>]*>)/i;
  if (navOpenRe.test(cleaned)) {
    return cleaned.replace(navOpenRe, `$1${logoTag}`);
  }

  return cleaned;
}
