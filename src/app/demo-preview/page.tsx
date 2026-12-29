import type { Metadata } from 'next';
import { BreadcrumbJsonLd } from '@/components/seo/JsonLd';
import DemoPreviewBuilder from '@/components/features/demo/DemoPreviewBuilder';

const domain = 'https://astrasai.in';

export const metadata: Metadata = {
  title: 'Live AI Website Design Preview',
  description:
    'Enter your business details, pick your brand colors and theme, and instantly preview a custom AI-generated responsive website demo directly on Astras AI.',
  keywords: [
    'AI website design preview',
    'free AI website mockup generator',
    'live website design demo',
    'Astras AI website generator',
    'custom website preview Bangalore',
  ],
  alternates: { canonical: `${domain}/demo-preview` },
  openGraph: {
    title: 'Live AI Website Design Preview | Astras AI',
    description:
      'Instantly generate and preview a custom responsive website demo with your business details, brand colors, and light/dark theme.',
    url: `${domain}/demo-preview`,
    locale: 'en_IN',
    images: [
      {
        url: `${domain}/opengraph-image`,
        width: 1200,
        height: 630,
        alt: 'Live AI Website Design Preview — Astras AI',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Live AI Website Design Preview | Astras AI',
    description:
      'Enter your business details and colors to generate a live responsive website preview in seconds.',
    images: [`${domain}/opengraph-image`],
  },
};

export default function DemoPreviewPage() {
  return (
    <div className="h-[100dvh] pt-[60px] canvas-teal dark:bg-[#071921] overflow-hidden">
      <BreadcrumbJsonLd
        items={[
          { name: 'Home', href: '/' },
          { name: 'Live AI Demo Preview', href: '/demo-preview' },
        ]}
      />
      <DemoPreviewBuilder />
    </div>
  );
}
