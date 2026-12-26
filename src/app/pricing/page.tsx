import { Metadata } from 'next';
import { serializeJsonLd } from '@/lib/security/safeJsonLd';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import Breadcrumb from '@/components/ui/Breadcrumb';
import PricingClient from '@/components/features/pricing/PricingClient';
import { BreadcrumbJsonLd } from '@/components/seo/JsonLd';
import { OFFER_CATALOG_ITEMS } from '@/data/pricingData';

const domain = 'https://astrasai.in';

export const metadata: Metadata = {
  title: 'Pricing — AI Websites, Apps & Agents (INR & USD)',
  description:
    'Transparent INR & USD pricing for AI website development, mobile apps, AI agents, and digital marketing. Starting from ₹15,000 (~$162 USD) with an interactive project cost estimator.',
  keywords: [
    'AI website cost India',
    'AI agency pricing Bangalore',
    'AI app development cost USD',
    'how much AI website costs',
    'AI agent development price',
    'digital marketing pricing India',
    'mobile app development cost Bangalore',
    'startup MVP price India',
    'AI agency cost calculator',
  ],
  alternates: { canonical: `${domain}/pricing` },
  openGraph: {
    title: 'Pricing — Astras AI | INR & USD Plans & Cost Estimator',
    description:
      'Transparent INR & USD pricing for AI websites, apps, agents, and marketing with an instant cost estimator.',
    url: `${domain}/pricing`,
    locale: 'en_IN',
    images: [
      {
        url: `${domain}/opengraph-image`,
        width: 1200,
        height: 630,
        alt: 'Astras AI Pricing — INR & USD Plans',
      },
    ],
  },
};

const offerCatalogSchema = {
  '@context': 'https://schema.org',
  '@type': 'OfferCatalog',
  name: 'Astras AI Service Pricing',
  url: `${domain}/pricing`,
  itemListElement: OFFER_CATALOG_ITEMS.map((item) => ({
    '@type': 'Offer',
    itemOffered: { '@type': 'Service', name: item.name },
    price: String(item.priceInr),
    priceCurrency: 'INR',
  })),
};

export default function PricingPage() {
  return (
    <div className="min-h-screen text-[#0F172A] pt-32 pb-24 px-5 md:px-8 relative overflow-hidden">
      <BreadcrumbJsonLd
        items={[
          { name: 'Home', href: '/' },
          { name: 'Pricing', href: '/pricing' },
        ]}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(offerCatalogSchema) }}
      />

      <div className="max-w-7xl mx-auto relative z-10">
        {/* Header */}
        <div className="max-w-3xl mx-auto text-center mb-10 space-y-6">
          <div className="flex justify-center">
            <Breadcrumb items={[{ label: 'Home', href: '/' }, { label: 'Pricing' }]} />
          </div>

          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-sky-200/80 bg-sky-50/90 text-sky-700 text-xs font-mono uppercase tracking-[0.16em]">
            <span className="w-1.5 h-1.5 rounded-full bg-sky-500" />
            Transparent Investment
          </div>

          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold tracking-[-0.04em] leading-[1.06] text-[#07212B]">
            Clear{' '}
            <span className="font-editorial italic font-normal text-[#0C7C92]">Pricing Plans</span>
          </h1>

          <p className="text-base sm:text-lg text-slate-600 leading-relaxed">
            No hidden retainers or surprise clauses. Switch between INR and USD, or estimate your
            custom project below.
          </p>
        </div>

        <PricingClient />

        {/* Bottom CTA */}
        <div className="mt-24 max-w-4xl mx-auto rounded-3xl porcelain-mint p-10 sm:p-14 text-center">
          <h2 className="text-2xl sm:text-4xl font-bold text-[#07212B] mb-4">
            Have Pricing Questions?
          </h2>
          <p className="text-slate-600 mb-8 max-w-xl mx-auto text-sm sm:text-base leading-relaxed">
            Every custom build starts with a free 30-minute consultation and a transparent
            milestone roadmap.
          </p>
          <div className="flex flex-wrap gap-3.5 justify-center">
            <Link
              href="/faq"
              className="px-7 py-3.5 border border-slate-200/90 bg-white/90 hover:border-emerald-300 text-slate-800 rounded-full transition-colors text-sm font-medium shadow-sm"
            >
              View FAQ
            </Link>
            <Link
              href="/contact"
              className="aurora-btn px-7 py-3.5 font-semibold rounded-full inline-flex items-center gap-2 text-sm"
            >
              Book Free Consultation <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
