import { MetadataRoute } from 'next';

const UPDATED_CORE = '2026-12-21';
const UPDATED_BLOG = '2026-12-21';

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = 'https://astrasai.in';

  const servicePages = [
    'ai-website-development',
    'mobile-app-development',
    'ai-agents',
    'digital-marketing',
    'business-automation',
    'startup-mvp',
    'seo-optimization',
    'social-media',
    'custom-software',
    'academic-projects',
    'profile-building',
    'career-mentorship',
  ];

  const blogPosts = [
    'ai-website-cost-india',
    'what-is-an-ai-agent',
    'best-ai-agencies-bangalore',
    'nextjs-vs-wordpress-ai-websites',
    'startup-mvp-with-ai-30-days',
    'flutter-vs-react-native-ai-apps',
  ];

  return [
    { url: baseUrl, lastModified: UPDATED_CORE, changeFrequency: 'weekly', priority: 1.0 },
    {
      url: `${baseUrl}/services`,
      lastModified: UPDATED_CORE,
      changeFrequency: 'weekly',
      priority: 0.95,
    },
    {
      url: `${baseUrl}/about`,
      lastModified: UPDATED_CORE,
      changeFrequency: 'monthly',
      priority: 0.85,
    },
    {
      url: `${baseUrl}/contact`,
      lastModified: UPDATED_CORE,
      changeFrequency: 'monthly',
      priority: 0.85,
    },
    {
      url: `${baseUrl}/features`,
      lastModified: UPDATED_CORE,
      changeFrequency: 'monthly',
      priority: 0.8,
    },
    {
      url: `${baseUrl}/pricing`,
      lastModified: UPDATED_CORE,
      changeFrequency: 'monthly',
      priority: 0.9,
    },
    {
      url: `${baseUrl}/tools`,
      lastModified: UPDATED_CORE,
      changeFrequency: 'weekly',
      priority: 0.9,
    },
    {
      url: `${baseUrl}/demo-preview`,
      lastModified: UPDATED_CORE,
      changeFrequency: 'weekly',
      priority: 0.9,
    },
    {
      url: `${baseUrl}/agent`,
      lastModified: UPDATED_CORE,
      changeFrequency: 'weekly',
      priority: 0.9,
    },
    {
      url: `${baseUrl}/tools/seo-snapshot`,
      lastModified: UPDATED_CORE,
      changeFrequency: 'weekly',
      priority: 0.9,
    },
    {
      url: `${baseUrl}/tools/invoice-auditor`,
      lastModified: UPDATED_CORE,
      changeFrequency: 'weekly',
      priority: 0.9,
    },
    {
      url: `${baseUrl}/tools/doc-studio`,
      lastModified: UPDATED_CORE,
      changeFrequency: 'weekly',
      priority: 0.9,
    },
    {
      url: `${baseUrl}/tools/claim-evidence`,
      lastModified: UPDATED_CORE,
      changeFrequency: 'weekly',
      priority: 0.9,
    },
    {
      url: `${baseUrl}/tools/voice-studio`,
      lastModified: UPDATED_CORE,
      changeFrequency: 'weekly',
      priority: 0.9,
    },
    {
      url: `${baseUrl}/tools/url-inspector`,
      lastModified: UPDATED_CORE,
      changeFrequency: 'weekly',
      priority: 0.85,
    },
    {
      url: `${baseUrl}/tools/rag-sandbox`,
      lastModified: UPDATED_CORE,
      changeFrequency: 'weekly',
      priority: 0.9,
    },
    {
      url: `${baseUrl}/faq`,
      lastModified: UPDATED_CORE,
      changeFrequency: 'monthly',
      priority: 0.8,
    },
    {
      url: `${baseUrl}/case-studies`,
      lastModified: UPDATED_CORE,
      changeFrequency: 'monthly',
      priority: 0.85,
    },
    {
      url: `${baseUrl}/blog`,
      lastModified: UPDATED_BLOG,
      changeFrequency: 'weekly',
      priority: 0.85,
    },

    ...servicePages.map((slug) => ({
      url: `${baseUrl}/services/${slug}`,
      lastModified: UPDATED_CORE,
      changeFrequency: 'monthly' as const,
      priority: 0.9,
    })),

    ...blogPosts.map((slug) => ({
      url: `${baseUrl}/blog/${slug}`,
      lastModified: UPDATED_BLOG,
      changeFrequency: 'monthly' as const,
      priority: 0.75,
    })),
  ];
}
