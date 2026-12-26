import { MetadataRoute } from 'next';

const DISALLOWED = ['/private/', '/api/', '/admin', '/dashboard', '/login', '/widget/'];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: '*', allow: '/', disallow: DISALLOWED },
      // Major search engines
      { userAgent: 'Googlebot', allow: '/', disallow: DISALLOWED },
      { userAgent: 'Bingbot', allow: '/', disallow: DISALLOWED },
      { userAgent: 'DuckDuckBot', allow: '/', disallow: DISALLOWED },
      // AI crawlers explicitly allowed for GEO (Generative Engine Optimization)
      { userAgent: 'GPTBot', allow: '/', disallow: DISALLOWED },
      { userAgent: 'ChatGPT-User', allow: '/', disallow: DISALLOWED },
      { userAgent: 'anthropic-ai', allow: '/', disallow: DISALLOWED },
      { userAgent: 'ClaudeBot', allow: '/', disallow: DISALLOWED },
      { userAgent: 'PerplexityBot', allow: '/', disallow: DISALLOWED },
      { userAgent: 'Google-Extended', allow: '/', disallow: DISALLOWED },
      { userAgent: 'Gemini', allow: '/', disallow: DISALLOWED },
      { userAgent: 'cohere-ai', allow: '/', disallow: DISALLOWED },
    ],
    sitemap: 'https://astrasai.in/sitemap.xml',
    host: 'https://astrasai.in',
  };
}
