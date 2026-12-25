const ALLOWED_SCRIPT_SRC_RE = /^https:\/\/cdn\.tailwindcss\.com(?:[/?#].*)?$/i;
const ALLOWED_LINK_HREF_RE =
  /^https:\/\/(?:fonts\.googleapis\.com|fonts\.gstatic\.com)(?:[/?#].*)?$/i;
const UNSAFE_URI_RE = /^(?:javascript|vbscript):|^data:\s*text\/html/i;

/**
 * Sanitizes LLM-generated HTML before rendering in <iframe srcDoc> or downloading
 * locally so untrusted scripts, iframes, embeds, trackers, redirects, and phishing
 * form actions are stripped even outside the iframe sandbox.
 */
export function sanitizeGeneratedHtml(rawHtml: string): string {
  let html = rawHtml;

  // Strip dangerous container elements completely
  html = html.replace(
    /<(iframe|frame|frameset|object|embed|applet)\b[\s\S]*?(?:<\/\1\s*>|\/>|>)/gi,
    ''
  );
  // Strip <base> and <meta http-equiv="refresh">
  html = html.replace(/<base\b[^>]*>/gi, '');
  html = html.replace(/<meta\b[^>]*http-equiv\s*=\s*["']?refresh["']?[^>]*>/gi, '');

  // Keep only the Tailwind CDN external script; allow inline scripts (tailwind.config / nav toggle)
  html = html.replace(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi, (full, attrs: string) => {
    const srcMatch = attrs.match(/\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
    if (!srcMatch) return full;
    const src = (srcMatch[1] ?? srcMatch[2] ?? srcMatch[3] ?? '').trim();
    return ALLOWED_SCRIPT_SRC_RE.test(src) ? full : '';
  });

  // Restrict external stylesheet/preconnect <link> tags strictly to Google Fonts
  html = html.replace(/<link\b([^>]*)>/gi, (full, attrs: string) => {
    const hrefMatch = attrs.match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
    if (!hrefMatch) return '';
    const href = (hrefMatch[1] ?? hrefMatch[2] ?? hrefMatch[3] ?? '').trim();
    return ALLOWED_LINK_HREF_RE.test(href) ? full : '';
  });

  // Strip remote tracking images (allow inline data:image/svg+xml only)
  html = html.replace(/<img\b([^>]*)>/gi, (full, attrs: string) => {
    const srcMatch = attrs.match(/\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
    if (!srcMatch) return '';
    const src = (srcMatch[1] ?? srcMatch[2] ?? srcMatch[3] ?? '').trim();
    return /^data:image\/(?:svg\+xml|png|jpeg|webp);/i.test(src) ? full : '';
  });

  // Neutralize form action and formaction attributes to prevent phishing POSTs
  html = html.replace(/\b(action|formaction)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '$1="#"');

  // Neutralize javascript:/vbscript:/data:text/html URIs in href and src attributes
  html = html.replace(
    /\b(href|src)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi,
    (full, attr: string, dq: string | undefined, sq: string | undefined) => {
      const val = (dq ?? sq ?? '').trim();
      return UNSAFE_URI_RE.test(val) ? `${attr}="#"` : full;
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
