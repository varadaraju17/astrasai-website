import type { Metadata } from 'next';

const DOMAIN = 'https://astrasai.in';

interface PageSEO {
  title: string;
  description: string;
  pathname: string;
  keywords?: string[];
}

export function generatePageMetadata({
  title,
  description,
  pathname,
  keywords = [],
}: PageSEO): Metadata {
  const url = `${DOMAIN}${pathname}`;
  const ogTitle = title.length > 70 ? `${title.substring(0, 67)}...` : title;
  const ogDesc = description.length > 155 ? `${description.substring(0, 152)}...` : description;

  const ogAlt = /astras ai/i.test(title) ? title : `${title} | Astras AI`;

  return {
    title,
    description,
    keywords,
    alternates: { canonical: url },
    openGraph: {
      title: ogTitle,
      description: ogDesc,
      url,
      siteName: 'Astras AI',
      locale: 'en_IN',
      type: 'website',
      images: [
        {
          url: `${DOMAIN}/opengraph-image`,
          width: 1200,
          height: 630,
          alt: ogAlt,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: ogTitle,
      description: ogDesc,
      site: '@astras_ai',
      creator: '@astras_ai',
      images: [`${DOMAIN}/opengraph-image`],
    },
    robots: {
      index: true,
      follow: true,
      googleBot: { index: true, follow: true, 'max-snippet': -1 },
    },
  };
}
