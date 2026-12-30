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

const NAV_LINK_LABEL_RE =
  /^(?:services?|about(?:\s+us)?|process|how\s+it\s+works|pricing|plans?|features?|contact(?:\s+us)?|faq|blog|work|portfolio|case\s+studies|team|testimonials?|reviews?|book(?:\s+now|\s+appointment|\s+call)?|get\s+started|menu|home)$/i;

function normalizeText(value: string): string {
  return value
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function isBrandAnchor(attrs: string, innerHtml: string, businessNameNorm: string): boolean {
  const hrefMatch = attrs.match(/\bhref\s*=\s*["']([^"']*)["']/i);
  const href = (hrefMatch?.[1] ?? '').trim().toLowerCase();
  const isHomeHref =
    href === '' ||
    href === '/' ||
    href === '#' ||
    href === '#top' ||
    href === '#home' ||
    href === '#hero';
  const hasBrandClass = /\bclass\s*=\s*["'][^"']*\b(?:brand|logo|site-title)\b[^"']*["']/i.test(
    attrs
  );
  const ariaMatch = attrs.match(/\baria-label\s*=\s*["']([^"']*)["']/i);
  const ariaNorm = normalizeText(ariaMatch?.[1] ?? '');
  const textNorm = normalizeText(innerHtml);
  const combinedNorm = textNorm || ariaNorm;
  const matchesBusiness =
    businessNameNorm.length >= 2 &&
    combinedNorm.length >= 2 &&
    (combinedNorm === businessNameNorm ||
      combinedNorm.includes(businessNameNorm) ||
      businessNameNorm.includes(combinedNorm));
  if (NAV_LINK_LABEL_RE.test(textNorm) && !matchesBusiness && !hasBrandClass) return false;
  return hasBrandClass || matchesBusiness || (isHomeHref && !NAV_LINK_LABEL_RE.test(textNorm));
}

function findHeaderBounds(
  html: string
): { start: number; openEnd: number; end: number; tag: string } | null {
  // Mask HTML comments with equal-length spaces so <!-- <header>...</header> --> never steals the logo.
  const searchable = html.replace(/<!--[\s\S]*?-->/g, (comment) => ' '.repeat(comment.length));
  for (const tag of ['header', 'nav']) {
    const openRe = new RegExp(`<${tag}\\b[^>]*>`, 'i');
    const openMatch = openRe.exec(searchable);
    if (!openMatch) continue;
    const closeRe = new RegExp(`</${tag}>`, 'i');
    const closeMatch = closeRe.exec(searchable.slice(openMatch.index + openMatch[0].length));
    if (!closeMatch) continue;
    return {
      tag,
      start: openMatch.index,
      openEnd: openMatch.index + openMatch[0].length,
      end: openMatch.index + openMatch[0].length + closeMatch.index,
    };
  }
  return null;
}

/**
 * Safely injects a validated raster data-URI logo into the preview's header/nav
 * brand slot. Avoids injecting into menu links (e.g. "Services") when the brand
 * wordmark is rendered as a <span>/<div>/<h1>. Hides any AI-generated placeholder
 * SVG icon inside that brand container so only the user's real logo appears.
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
    '<style data-astras-logo-style="true">header a:has(> img[data-astras-logo="true"]) > svg, header a:has(> img[data-astras-logo="true"]) > div:has(> svg:only-child), nav a:has(> img[data-astras-logo="true"]) > svg, nav a:has(> img[data-astras-logo="true"]) > div:has(> svg:only-child), [data-astras-logo-wrap="true"] > svg { display: none !important; }</style>';

  const injectStyle = (html: string): string => {
    const headCloseIdx = html.search(/<\/head>/i);
    if (headCloseIdx !== -1) {
      return `${html.slice(0, headCloseIdx)}${hidePlaceholderSvgStyle}\n${html.slice(headCloseIdx)}`;
    }
    return `${hidePlaceholderSvgStyle}\n${html}`;
  };

  const bounds = findHeaderBounds(cleaned);
  if (!bounds) return cleaned;

  const inner = cleaned.slice(bounds.openEnd, bounds.end);
  const businessNameNorm = normalizeText(businessName);

  // Strip <nav>...</nav> range when searching for brand slots inside <header>
  const navRangeMatch = bounds.tag === 'header' ? /<nav\b[^>]*>[\s\S]*?<\/nav>/i.exec(inner) : null;
  const headerBeforeNav = navRangeMatch ? inner.slice(0, navRangeMatch.index) : inner;

  const insertAt = (absPos: number): string =>
    injectStyle(`${cleaned.slice(0, absPos)}${logoTag}${cleaned.slice(absPos)}`);

  // Priority 1: Explicit brand anchor anywhere inside <header> (prefers matching name / #top / brand class, skips menu links)
  const anchorRe = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
  let anchorMatch: RegExpExecArray | null;
  while ((anchorMatch = anchorRe.exec(inner)) !== null) {
    if (isBrandAnchor(anchorMatch[1] ?? '', anchorMatch[2] ?? '', businessNameNorm)) {
      const openLen = anchorMatch[0].indexOf('>') + 1;
      return insertAt(bounds.openEnd + anchorMatch.index + openLen);
    }
  }

  // Priority 2: Non-anchor brand wordmark (<span>, <div>, <h1>, <p>) before <nav> matching businessName or brand/logo class
  if (bounds.tag === 'header' && headerBeforeNav.length > 0) {
    const elRe = /<(div|span|h1|p)\b([^>]*)>([^<]{1,80})<\/\1>/gi;
    let elMatch: RegExpExecArray | null;
    while ((elMatch = elRe.exec(headerBeforeNav)) !== null) {
      const attrs = elMatch[2] ?? '';
      const textNorm = normalizeText(elMatch[3] ?? '');
      const hasBrandClass = /\bclass\s*=\s*["'][^"']*\b(?:brand|logo|site-title)\b[^"']*["']/i.test(
        attrs
      );
      const matchesBusiness =
        businessNameNorm.length >= 2 &&
        textNorm.length >= 2 &&
        (textNorm === businessNameNorm ||
          textNorm.includes(businessNameNorm) ||
          businessNameNorm.includes(textNorm));
      if (hasBrandClass || matchesBusiness) {
        return insertAt(bounds.openEnd + elMatch.index);
      }
    }

    // Priority 3: First <a> strictly outside <nav> inside <header> (skipping obvious menu labels)
    const outsideAnchorRe = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
    while ((anchorMatch = outsideAnchorRe.exec(headerBeforeNav)) !== null) {
      const textNorm = normalizeText(anchorMatch[2] ?? '');
      if (!NAV_LINK_LABEL_RE.test(textNorm)) {
        const openLen = anchorMatch[0].indexOf('>') + 1;
        return insertAt(bounds.openEnd + anchorMatch.index + openLen);
      }
    }
  }

  // Priority 4: Fallback right after opening <header> / <nav> tag — never inside a menu link like "Services"
  return insertAt(bounds.openEnd);
}
