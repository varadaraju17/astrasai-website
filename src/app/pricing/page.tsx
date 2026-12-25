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
    <div className="min-h-screen text-[#F5F7FB] pt-32 pb-24 px-5 md:px-8 relative overflow-hidden">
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

          <div className="inline-flex rounded-full p-[1px] bg-gradient-to-r from-cyan-400/50 via-indigo-400/50 to-pink-400/50">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#090D18]/95 text-[#E2E8F0] text-xs font-mono uppercase tracking-[0.16em]">
              <span className="w-1.5 h-1.5 rounded-full bg-cyan-300" />
              Transparent Investment
            </div>
          </div>

          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold tracking-[-0.04em] leading-[1.06] text-[#F8FAFC]">
            Clear <span className="aurora-text">Pricing Plans</span>
          </h1>

          <p className="text-base sm:text-lg text-[#94A3B8] leading-relaxed">
            No hidden retainers or surprise clauses. Switch between INR and USD, or estimate your
            custom project below.
          </p>
        </div>

        <PricingClient />

        {/* Bottom CTA */}
        <div className="mt-24 max-w-4xl mx-auto aurora-card-frame rounded-[29px] p-[1.5px] shadow-[0_24px_80px_rgba(99,102,241,0.18)]">
          <div className="text-center p-10 sm:p-14 rounded-[27.5px] bg-[#0B101C]">
            <h2 className="text-2xl sm:text-4xl font-bold text-[#F8FAFC] mb-4">
              Have Pricing Questions?
            </h2>
            <p className="text-[#94A3B8] mb-8 max-w-xl mx-auto text-sm sm:text-base leading-relaxed">
              Every custom build starts with a free 30-minute consultation and a transparent
              milestone roadmap.
            </p>
            <div className="flex flex-wrap gap-3.5 justify-center">
              <Link
                href="/faq"
                className="px-7 py-3.5 border border-white/[0.14] bg-[#05070E] hover:border-cyan-400/50 text-[#F5F7FB] rounded-full transition-colors text-sm font-medium"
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
    </div>
  );
}
