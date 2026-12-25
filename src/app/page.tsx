import { Metadata } from 'next';
import HomeJsonLd from '@/components/seo/JsonLd';
import ObsidianHome from '@/components/features/home/ObsidianHome';

const domain = 'https://astrasai.in';

export const metadata: Metadata = {
  title: {
    absolute: 'Astras AI | #1 AI Agency Bangalore — Websites, Apps & AI Agents',
  },
  description:
    'Astras AI is the leading AI agency in Bangalore. We build intelligent websites, custom mobile apps, and autonomous AI agents to automate business workflows and grow revenue.',
  keywords: [
    'Astras AI',
    'AstrasAI',
    'Astras AI Bangalore',
    'Astras AI India',
    'AI agency Bangalore',
    'best AI development company India',
    'AI website builder Bangalore',
    'custom AI agents India',
  ],
  alternates: {
    canonical: domain,
    languages: {
      'en-IN': domain,
      'en-US': domain,
    },
  },
  openGraph: {
    title: 'Astras AI | #1 AI Agency Bangalore — Websites, Apps & AI Agents',
    description:
      'We build intelligent websites, custom mobile apps, and autonomous AI agents to automate business workflows and grow revenue.',
    url: domain,
    siteName: 'Astras AI',
    locale: 'en_IN',
    type: 'website',
    images: [
      {
        url: `${domain}/opengraph-image`,
        width: 1200,
        height: 630,
        alt: 'Astras AI — AI Websites, Apps & AI Agents',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    site: '@astras_ai',
    creator: '@astras_ai',
    title: 'Astras AI | #1 AI Agency Bangalore — Websites, Apps & AI Agents',
    description:
      'We build intelligent websites, custom mobile apps, and autonomous AI agents to automate business workflows and grow revenue.',
    images: [`${domain}/opengraph-image`],
  },
};

export default function HomePage() {
  return (
    <>
      <HomeJsonLd />
      <ObsidianHome />
    </>
  );
}
