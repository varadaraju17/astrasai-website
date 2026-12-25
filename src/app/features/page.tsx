import { Metadata } from 'next';
import Features from '@/components/features/marketing/Features';
import { BreadcrumbJsonLd } from '@/components/seo/JsonLd';

const domain = 'https://astrasai.in';

export const metadata: Metadata = {
  title: 'Features — AI Technology Capabilities',
  description:
    'Discover what makes Astras AI stand out: cutting-edge AI engineering, rapid delivery, enterprise-grade security, and cloud-native scalability.',
  keywords: [
    'AI agency features India',
    'why choose Astras AI',
    'AI technology capabilities',
    'top AI development features Bangalore',
    'enterprise AI solutions India',
    'AI agency advantages',
  ],
  alternates: {
    canonical: `${domain}/features`,
  },
  openGraph: {
    title: 'Why Astras AI — Capabilities that Set Us Apart',
    description:
      'From AI websites to autonomous agents — discover the technology, process, and engineering behind Astras AI.',
    url: `${domain}/features`,
    images: [
      {
        url: `${domain}/opengraph-image`,
        width: 1200,
        height: 630,
        alt: 'Astras AI Features & Capabilities',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Why Choose Astras AI — AI Capabilities',
    description:
      'From AI websites to autonomous agents — discover the technology, process, and engineering behind Astras AI.',
    images: [`${domain}/opengraph-image`],
  },
};

export default function FeaturesPage() {
  return (
    <>
      <BreadcrumbJsonLd
        items={[
          { name: 'Home', href: '/' },
          { name: 'Features', href: '/features' },
        ]}
      />
      <Features />
    </>
  );
}
