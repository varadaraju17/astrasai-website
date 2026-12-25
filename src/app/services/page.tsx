import { Metadata } from 'next';
import Services from '@/components/features/services/Services';
import { BreadcrumbJsonLd } from '@/components/seo/JsonLd';

const domain = 'https://astrasai.in';

export const metadata: Metadata = {
  title: 'AI Services — Websites, Apps, Agents & SEO',
  description:
    "Explore Astras AI's full suite of services: AI-powered websites, mobile app development, custom AI agents, digital marketing, startup MVPs, and business automation.",
  keywords: [
    'AI services Bangalore',
    'website development services India',
    'mobile app development services Bangalore',
    'AI agent development services',
    'digital marketing services Bangalore',
    'Brahmastra AI services',
    'Sudarshana Chakra services',
    'startup MVP development services India',
    'business automation services Bangalore',
    'custom software development India',
  ],
  alternates: {
    canonical: `${domain}/services`,
  },
  openGraph: {
    title: 'AI Services — Websites, Apps, AI Agents & Marketing | Astras AI',
    description:
      'Full-service AI agency in Bangalore building intelligent websites, apps, AI agents, and performance marketing campaigns.',
    url: `${domain}/services`,
    images: [
      { url: `${domain}/opengraph-image`, width: 1200, height: 630, alt: 'Astras AI Services' },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'AI Services — Websites, Apps & AI Agents | Astras AI',
    description:
      "Explore Astras AI's full suite: AI websites, apps, agents, and digital marketing services.",
    images: [`${domain}/opengraph-image`],
  },
};

export default function ServicesPage() {
  return (
    <>
      <BreadcrumbJsonLd
        items={[
          { name: 'Home', href: '/' },
          { name: 'Services', href: '/services' },
        ]}
      />
      <Services />
    </>
  );
}
