import type { SeoCheckItem, SeoSnapshotResult } from '@/lib/agent/types';

function decodeBasic(input: string): string {
  return input
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function scoreToGrade(score: number): 'A' | 'B' | 'C' | 'D' | 'F' {
  if (score >= 90) return 'A';
  if (score >= 78) return 'B';
  if (score >= 65) return 'C';
  if (score >= 50) return 'D';
  return 'F';
}

/**
 * Deterministic zero-token technical SEO audit over static HTML.
 * Never makes any LLM call and never stores raw page content.
 */
export function analyzeTechnicalSeo(html: string, url: string): SeoSnapshotResult {
  const titleRaw = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '';
  const title = decodeBasic(titleRaw).slice(0, 180);

  const metaDescRaw =
    html.match(/<meta[^>]*name=["']description["'][^>]*content=["']([\s\S]*?)["'][^>]*>/i)?.[1] ??
    html.match(/<meta[^>]*content=["']([\s\S]*?)["'][^>]*name=["']description["'][^>]*>/i)?.[1] ??
    '';
  const metaDescription = decodeBasic(metaDescRaw).slice(0, 320);

  const h1Count = (html.match(/<h1\b[^>]*>/gi) || []).length;
  const h2Count = (html.match(/<h2\b[^>]*>/gi) || []).length;
  const hasViewport = /<meta[^>]*name=["']viewport["'][^>]*>/i.test(html);
  const hasCanonical = /<link[^>]*rel=["']canonical["'][^>]*>/i.test(html);
  const hasOgTitle = /<meta[^>]*property=["']og:title["'][^>]*>/i.test(html);
  const hasOgDesc = /<meta[^>]*property=["']og:description["'][^>]*>/i.test(html);
  const hasOgImage = /<meta[^>]*property=["']og:image["'][^>]*>/i.test(html);
  const hasJsonLd = /<script[^>]*type=["']application\/ld\+json["'][^>]*>/i.test(html);
  const hasNoindex = /<meta[^>]*name=["']robots["'][^>]*content=["'][^"']*noindex/i.test(html);

  const imgTags = html.match(/<img\b[^>]*>/gi) || [];
  const imgsWithAlt = imgTags.filter((tag) => /\balt\s*=\s*["'][^"']+["']/i.test(tag)).length;
  const altRatio = imgTags.length === 0 ? 1 : imgsWithAlt / imgTags.length;

  const anchorTags = html.match(/<a\b[^>]*href=["']([^"']+)["']/gi) || [];
  const host = (() => {
    try {
      return new URL(url).hostname.replace(/^www\./i, '').toLowerCase();
    } catch {
      return '';
    }
  })();
  let internalLinks = 0;
  for (const tag of anchorTags) {
    const href = tag.match(/href=["']([^"']+)["']/i)?.[1] ?? '';
    if (href.startsWith('/') || href.startsWith('#') || (host && href.toLowerCase().includes(host))) {
      internalLinks += 1;
    }
  }

  const bodyText = decodeBasic(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
  );
  const wordCount = bodyText ? bodyText.split(/\s+/).filter(Boolean).length : 0;

  const checks: SeoCheckItem[] = [
    {
      id: 'title',
      label: 'Title Tag (30–65 chars)',
      maxScore: 15,
      score: title.length >= 30 && title.length <= 65 ? 15 : title.length > 0 ? 8 : 0,
      status: title.length >= 30 && title.length <= 65 ? 'pass' : title.length > 0 ? 'warn' : 'fail',
      detail: title
        ? `${title.length} chars: "${title.slice(0, 60)}${title.length > 60 ? '…' : ''}"`
        : 'Missing <title> tag.',
    },
    {
      id: 'meta_desc',
      label: 'Meta Description (110–165 chars)',
      maxScore: 15,
      score:
        metaDescription.length >= 110 && metaDescription.length <= 165
          ? 15
          : metaDescription.length > 0
            ? 8
            : 0,
      status:
        metaDescription.length >= 110 && metaDescription.length <= 165
          ? 'pass'
          : metaDescription.length > 0
            ? 'warn'
            : 'fail',
      detail: metaDescription ? `${metaDescription.length} chars detected.` : 'Missing meta description.',
    },
    {
      id: 'h1',
      label: 'Single H1 Heading',
      maxScore: 12,
      score: h1Count === 1 ? 12 : h1Count > 1 ? 6 : 0,
      status: h1Count === 1 ? 'pass' : h1Count > 1 ? 'warn' : 'fail',
      detail: `${h1Count} <h1> and ${h2Count} <h2> tags found.`,
    },
    {
      id: 'viewport',
      label: 'Mobile Viewport Meta',
      maxScore: 10,
      score: hasViewport ? 10 : 0,
      status: hasViewport ? 'pass' : 'fail',
      detail: hasViewport ? 'Responsive viewport tag present.' : 'Missing mobile viewport tag.',
    },
    {
      id: 'canonical',
      label: 'Canonical URL',
      maxScore: 10,
      score: hasCanonical ? 10 : 0,
      status: hasCanonical ? 'pass' : 'warn',
      detail: hasCanonical ? 'Canonical link tag detected.' : 'Missing <link rel="canonical">.',
    },
    {
      id: 'open_graph',
      label: 'Open Graph Social Tags',
      maxScore: 10,
      score: (hasOgTitle ? 4 : 0) + (hasOgDesc ? 3 : 0) + (hasOgImage ? 3 : 0),
      status: hasOgTitle && hasOgDesc && hasOgImage ? 'pass' : hasOgTitle || hasOgDesc ? 'warn' : 'fail',
      detail: `og:title ${hasOgTitle ? '✓' : '✗'}, og:description ${hasOgDesc ? '✓' : '✗'}, og:image ${hasOgImage ? '✓' : '✗'}`,
    },
    {
      id: 'schema',
      label: 'Structured Data (JSON-LD)',
      maxScore: 10,
      score: hasJsonLd ? 10 : 0,
      status: hasJsonLd ? 'pass' : 'warn',
      detail: hasJsonLd ? 'JSON-LD schema script detected.' : 'No JSON-LD structured data found.',
    },
    {
      id: 'img_alt',
      label: 'Image Alt Text Coverage',
      maxScore: 6,
      score: Math.round(altRatio * 6),
      status: altRatio >= 0.9 ? 'pass' : altRatio >= 0.5 ? 'warn' : 'fail',
      detail:
        imgTags.length === 0
          ? 'No <img> tags in static HTML.'
          : `${imgsWithAlt}/${imgTags.length} images have alt text.`,
    },
    {
      id: 'links',
      label: 'Internal Linking',
      maxScore: 6,
      score: internalLinks >= 3 ? 6 : internalLinks >= 1 ? 3 : 0,
      status: internalLinks >= 3 ? 'pass' : internalLinks >= 1 ? 'warn' : 'fail',
      detail: `${internalLinks} internal / anchor links (${anchorTags.length} total).`,
    },
    {
      id: 'content_index',
      label: 'Indexability & Content Depth',
      maxScore: 6,
      score: hasNoindex ? 0 : wordCount >= 250 ? 6 : wordCount >= 80 ? 3 : 1,
      status: hasNoindex ? 'fail' : wordCount >= 250 ? 'pass' : 'warn',
      detail: hasNoindex
        ? 'Warning: page has a noindex meta robots directive.'
        : `${wordCount} words parsed from static HTML.`,
    },
  ];

  const totalScore = checks.reduce((sum, c) => sum + c.score, 0);
  const topFixes = checks
    .filter((c) => c.status !== 'pass')
    .sort((a, b) => (b.maxScore - b.score) - (a.maxScore - a.score))
    .slice(0, 6)
    .map((c) => `${c.label}: ${c.detail}`);

  return {
    url,
    totalScore,
    grade: scoreToGrade(totalScore),
    title,
    metaDescription,
    wordCount,
    checks,
    topFixes,
  };
}
