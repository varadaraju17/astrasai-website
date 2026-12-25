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
  return html
    .replace(/<img\b[^>]*\bdata-astras-logo="true"[^>]*\/?>/gi, '')
    .replace(/<style\b[^>]*\bdata-astras-logo-style="true"[^>]*>[\s\S]*?<\/style>/gi, '');
}

/**
 * Safely injects a validated raster data-URI logo into the preview's header/nav
 * brand slot. Hides any AI-generated placeholder SVG icon inside that brand
 * link so only the user's real logo appears. Falls back cleanly if no container matches.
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
  const hidePlaceholderSvgStyle =
    '<style data-astras-logo-style="true">header a:has(> img[data-astras-logo="true"]) > svg, header a:has(> img[data-astras-logo="true"]) > div:has(> svg:only-child), nav a:has(> img[data-astras-logo="true"]) > svg, nav a:has(> img[data-astras-logo="true"]) > div:has(> svg:only-child) { display: none !important; }</style>';

  const injectStyle = (html: string): string => {
    const headCloseIdx = html.search(/<\/head>/i);
    if (headCloseIdx !== -1) {
      return `${html.slice(0, headCloseIdx)}${hidePlaceholderSvgStyle}\n${html.slice(headCloseIdx)}`;
    }
    return `${hidePlaceholderSvgStyle}\n${html}`;
  };

  // Prefer the first <a> strictly inside <header>...</header> (brand link)
  const headerAnchorRe = /(<header\b(?:(?!<\/header>)[\s\S])*?<a\b[^>]*>)/i;
  if (headerAnchorRe.test(cleaned)) {
    return injectStyle(cleaned.replace(headerAnchorRe, `$1${logoTag}`));
  }

  // Fallback: first <a> strictly inside <nav>...</nav>
  const navAnchorRe = /(<nav\b(?:(?!<\/nav>)[\s\S])*?<a\b[^>]*>)/i;
  if (navAnchorRe.test(cleaned)) {
    return injectStyle(cleaned.replace(navAnchorRe, `$1${logoTag}`));
  }

  // Fallback: right after <header> or <nav> opening tag
  const headerOpenRe = /(<header\b[^>]*>)/i;
  if (headerOpenRe.test(cleaned)) {
    return injectStyle(cleaned.replace(headerOpenRe, `$1${logoTag}`));
  }

  const navOpenRe = /(<nav\b[^>]*>)/i;
  if (navOpenRe.test(cleaned)) {
    return injectStyle(cleaned.replace(navOpenRe, `$1${logoTag}`));
  }

  return cleaned;
}
