import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import Breadcrumb from '@/components/ui/Breadcrumb';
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
    <div className="min-h-screen text-[#F5F7FB] pt-32 pb-24 px-5 md:px-8 relative overflow-hidden">
      <BreadcrumbJsonLd
        items={[
          { name: 'Home', href: '/' },
          { name: 'Live AI Demo Preview', href: '/demo-preview' },
        ]}
      />

      <div className="max-w-7xl mx-auto relative z-10">
        {/* Header */}
        <div className="max-w-3xl mx-auto text-center mb-12 space-y-5">
          <div className="flex justify-center">
            <Breadcrumb
              items={[
                { label: 'Home', href: '/' },
                { label: 'Live Demo Preview' },
              ]}
            />
          </div>

          <div className="inline-flex rounded-full p-[1px] bg-gradient-to-r from-cyan-400/50 via-indigo-400/50 to-pink-400/50">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#090D18]/95 text-[#E2E8F0] text-xs font-mono uppercase tracking-[0.16em]">
              <span className="w-1.5 h-1.5 rounded-full bg-cyan-300" />
              Interactive Concept Studio
            </div>
          </div>

          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold tracking-[-0.04em] leading-[1.06] text-[#F8FAFC]">
            Live AI Website{' '}
            <span className="aurora-text">
              Design Preview
            </span>
          </h1>

          <p className="text-base sm:text-lg text-[#94A3B8] leading-relaxed">
            Describe your business, choose your brand colors, and preview a custom single-page
            website concept instantly in Desktop or Mobile view.
          </p>
        </div>

        <DemoPreviewBuilder />

        {/* Bottom CTA */}
        <div className="mt-20 max-w-4xl mx-auto aurora-card-frame rounded-[29px] p-[1.5px] shadow-[0_24px_80px_rgba(99,102,241,0.18)]">
          <div className="text-center p-10 sm:p-12 rounded-[27.5px] bg-[#0B101C]">
            <h2 className="text-2xl sm:text-3xl font-bold text-[#F8FAFC] mb-3">
              Love the Direction? Let&apos;s Build the Production Version.
            </h2>
            <p className="text-[#94A3B8] mb-7 max-w-xl mx-auto text-sm sm:text-base leading-relaxed">
              We turn your concept into a fast, SEO-ready Next.js website with custom AI agents, CMS,
              and analytics—starting from ₹15,000 (~$162 USD).
            </p>
            <div className="flex flex-wrap gap-3.5 justify-center">
              <Link
                href="/pricing#estimator"
                className="px-7 py-3.5 rounded-full border border-white/[0.14] bg-[#05070E] hover:border-cyan-400/50 text-[#F5F7FB] text-sm font-medium transition-colors"
              >
                Estimate Project Cost
              </Link>
              <Link
                href="/contact"
                className="aurora-btn px-7 py-3.5 rounded-full text-sm font-semibold inline-flex items-center gap-2"
              >
                Request Full Build <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
