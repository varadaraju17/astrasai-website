const ALLOWED_SCRIPT_SRC_RE = /^https:\/\/cdn\.tailwindcss\.com(?:[/?#].*)?$/i;
const ALLOWED_LINK_HREF_RE =
  /^https:\/\/(?:fonts\.googleapis\.com|fonts\.gstatic\.com)(?:[/?#].*)?$/i;
const UNSAFE_URI_RE = /^(?:javascript|vbscript):|^data:\s*text\/html/i;
const DANGEROUS_INLINE_SCRIPT_RE =
  /\b(?:document\.cookie|document\.write\s*\(|fetch\s*\(|XMLHttpRequest|eval\s*\(|new\s+Function\s*\(|Function\s*\(|window\.top|window\.open\s*\(|window\s*\[\s*['"]|parent\.location|top\.location|location\s*=|location\.(?:href\s*=|replace\s*\(|assign\s*\()|sendBeacon|WebSocket|EventSource|localStorage|sessionStorage|indexedDB|import\s*\()/i;

function decodeAttrEntities(value: string): string {
  return value
    .replace(/&#x([0-9a-f]+);?/gi, (_, hex: string) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : '';
    })
    .replace(/&#(\d+);?/g, (_, dec: string) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : '';
    })
    .replace(/&colon;/gi, ':')
    .replace(/&tab;/gi, '')
    .replace(/&newline;/gi, '');
}

function isUnsafeUri(rawValue: string): boolean {
  const decoded = decodeAttrEntities(rawValue);
  // Strip ASCII control chars, tabs, newlines, and leading/internal whitespace before scheme check
  const compact = decoded.replace(/[\x00-\x20\x7F]+/g, '');
  return UNSAFE_URI_RE.test(compact);
}

function sanitizeCssBlock(css: string): string {
  return css
    .replace(/@import\b[^;]*;?/gi, '')
    .replace(
      /url\s*\(\s*(['"]?)\s*(?:https?:|\/\/|javascript:|vbscript:|data:\s*text\/html)[^)]*\1\s*\)/gi,
      'none'
    );
}

/**
 * Sanitizes LLM-generated HTML before rendering in <iframe srcDoc> or downloading
 * locally so untrusted scripts, event handlers, iframes, embeds, trackers, redirects,
 * external CSS imports, and phishing form actions are stripped even outside the iframe sandbox.
 */
export function sanitizeGeneratedHtml(rawHtml: string): string {
  let html = rawHtml;

  // Strip dangerous container elements completely (handles quoted '>' inside attributes)
  html = html.replace(
    /<(iframe|frame|frameset|object|embed|applet|svg)\b(?:[^>"']|"[^"]*"|'[^']*')*(?:>[\s\S]*?<\/\1\s*>|\/>|>)/gi,
    ''
  );
  // Strip any stray unclosed dangerous tags
  html = html.replace(/<\/?(?:script|iframe|object|embed|svg)\b[^>]*>/gi, (tag) =>
    /^<script\b/i.test(tag) || /^<\/script\b/i.test(tag) ? tag : ''
  );
  // Strip <base> and <meta http-equiv="refresh">
  html = html.replace(/<base\b[^>]*>/gi, '');
  html = html.replace(/<meta\b[^>]*http-equiv\s*=\s*["']?refresh["']?[^>]*>/gi, '');

  // Strip CSS @import and external url(https?:...) in <style> blocks
  html = html.replace(
    /<style\b([^>]*)>([\s\S]*?)<\/style>/gi,
    (_full, attrs: string, css: string) => `<style${attrs}>${sanitizeCssBlock(css)}</style>`
  );

  // Keep only the Tailwind CDN external script; allow safe inline scripts (tailwind.config / nav toggle)
  html = html.replace(
    /<script\b([^>]*)>([\s\S]*?)<\/script>/gi,
    (full, attrs: string, body: string) => {
      const srcMatch = attrs.match(/\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
      if (srcMatch) {
        const src = (srcMatch[1] ?? srcMatch[2] ?? srcMatch[3] ?? '').trim();
        return ALLOWED_SCRIPT_SRC_RE.test(src) ? full : '';
      }
      return DANGEROUS_INLINE_SCRIPT_RE.test(body) ? '' : full;
    }
  );

  // Restrict external stylesheet/preconnect <link> tags strictly to Google Fonts
  html = html.replace(/<link\b([^>]*)>/gi, (full, attrs: string) => {
    const hrefMatch = attrs.match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
    if (!hrefMatch) return '';
    const href = (hrefMatch[1] ?? hrefMatch[2] ?? hrefMatch[3] ?? '').trim();
    return ALLOWED_LINK_HREF_RE.test(href) ? full : '';
  });

  // Strip remote tracking images and SVG data URIs (allow raster data:image URIs only)
  html = html.replace(/<img\b([^>]*)>/gi, (full, attrs: string) => {
    const srcMatch = attrs.match(/\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>/]+))/i);
    if (!srcMatch) return '';
    const src = (srcMatch[1] ?? srcMatch[2] ?? srcMatch[3] ?? '').trim();
    return /^data:image\/(?:png|jpeg|webp);/i.test(src) ? full : '';
  });

  // Strip ALL inline event handler attributes (on*) — space or slash-delimited, quoted or unquoted
  html = html.replace(/(?:\s|\/)on[a-z][a-z0-9_-]*\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>/]+)/gi, '');

  // Strip external url() / @import inside inline style attributes
  html = html.replace(
    /\bstyle\s*=\s*(?:"([^"]*)"|'([^']*)')/gi,
    (_full, dq: string | undefined, sq: string | undefined) => {
      const quote = dq !== undefined ? '"' : "'";
      const css = sanitizeCssBlock(dq ?? sq ?? '');
      return `style=${quote}${css}${quote}`;
    }
  );

  // Neutralize form action and formaction attributes to prevent phishing POSTs
  html = html.replace(/\b(action|formaction)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '$1="#"');

  // Neutralize javascript:/vbscript:/data:text/html URIs (quoted, unquoted, entity-encoded, or obfuscated)
  html = html.replace(
    /\b(href|src|xlink:href)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi,
    (
      full,
      attr: string,
      dq: string | undefined,
      sq: string | undefined,
      uq: string | undefined
    ) => {
      const val = (dq ?? sq ?? uq ?? '').trim();
      return isUnsafeUri(val) ? `${attr}="#"` : full;
    }
  );

  return html;
}

const JSX_LEAK_RE =
  /\{\s*\[[\s\S]{0,2000}?\.map\s*\(|\bclassName\s*=|\bkey\s*=\s*\{[^}]+\}|>\s*\{[a-zA-Z_][a-zA-Z0-9_]*\.[a-zA-Z_][a-zA-Z0-9_]*\}\s*</;

export function hasJsxLeak(html: string): boolean {
  const markupOnly = html
    .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[\s\S]*?<\/style>/gi, ' ');
  return JSX_LEAK_RE.test(markupOnly);
}

export function validatePreviewHtmlStructure(html: string): {
  valid: boolean;
  reason?: string;
} {
  if (!/<!doctype\s+html/i.test(html) || !/<\/html>/i.test(html)) {
    return { valid: false, reason: 'missing_html_envelope' };
  }
  if (html.length < 400) {
    return { valid: false, reason: 'too_short' };
  }
  if (hasJsxLeak(html)) {
    return { valid: false, reason: 'jsx_syntax_leak' };
  }
  const sectionHits = ['services', 'about', 'contact'].filter((id) =>
    new RegExp(`\\bid\\s*=\\s*["']${id}["']`, 'i').test(html)
  ).length;
  if (sectionHits < 1 && !/<section\b/i.test(html)) {
    return { valid: false, reason: 'missing_sections' };
  }
  return { valid: true };
}
