import { Metadata } from 'next';
import { serializeJsonLd } from '@/lib/security/safeJsonLd';
import Contact from '@/components/features/marketing/Contact';
import { BreadcrumbJsonLd } from '@/components/seo/JsonLd';

const domain = 'https://astrasai.in';

export const metadata: Metadata = {
  title: 'Contact Us — Start Your AI Project',
  description:
    'Ready to build an AI-powered website, app, or automation? Contact Astras AI in Bangalore for a free 30-minute consultation and transparent quote within 24 hours.',
  keywords: [
    'contact Astras AI',
    'hire AI agency Bangalore',
    'get a website quote India',
    'start AI project Bangalore',
    'website development consultation India',
    'AI agent development inquiry',
    'digital marketing agency contact Bangalore',
    'free consultation AI agency India',
  ],
  alternates: {
    canonical: `${domain}/contact`,
  },
  openGraph: {
    title: 'Contact Astras AI — Build Your AI Website, App or Agent',
    description:
      "Get in touch with Bangalore's AI agency. Free consultation for AI websites, apps, agents, and marketing.",
    url: `${domain}/contact`,
    images: [
      { url: `${domain}/opengraph-image`, width: 1200, height: 630, alt: 'Contact Astras AI' },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Contact Astras AI — Start Your Project Today',
    description:
      'Get a free consultation for AI websites, apps, agents, and digital marketing. Based in Bangalore, serving globally.',
    images: [`${domain}/opengraph-image`],
  },
};

export default function ContactPage() {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'ContactPage',
    name: 'Contact Astras AI',
    description:
      'Ready to build an AI-powered website, app, or automation? Contact Astras AI in Bangalore. Get a free consultation for website development, mobile apps, AI agents, and digital marketing services.',
    url: `${domain}/contact`,
    mainEntity: {
      '@type': 'LocalBusiness',
      name: 'Astras AI',
      image: `${domain}/logo.webp`,
      telephone: '+918197489255',
      email: 'services@astrasai.in',
      address: {
        '@type': 'PostalAddress',
        addressLocality: 'Bangalore',
        addressRegion: 'Karnataka',
        addressCountry: 'IN',
      },
      priceRange: '$$',
    },
  };

  return (
    <>
      <BreadcrumbJsonLd
        items={[
          { name: 'Home', href: '/' },
          { name: 'Contact', href: '/contact' },
        ]}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
      />
      <Contact />
    </>
  );
}
