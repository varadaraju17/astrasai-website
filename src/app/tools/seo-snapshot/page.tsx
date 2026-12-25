import type { Metadata } from 'next';
import { BreadcrumbJsonLd } from '@/components/seo/JsonLd';
import SeoSnapshotStudio from '@/components/features/tools/SeoSnapshotStudio';
import { generatePageMetadata } from '@/lib/seo/pageSeo';

export const metadata: Metadata = generatePageMetadata({
  title: 'Free Technical SEO Checker & AI Brand Mention Snapshot',
  description:
    'Run an instant 0-token technical SEO audit on any public website URL, plus an optional sampled AI Brand Mention Snapshot across free-tier models.',
  pathname: '/tools/seo-snapshot',
});

export default function SeoSnapshotPage() {
  return (
    <div className="pt-28 pb-24 px-5 min-h-[85vh]">
      <BreadcrumbJsonLd
        items={[
          { name: 'Home', href: '/' },
          { name: 'AI Tools', href: '/tools' },
          { name: 'SEO & Brand Snapshot', href: '/tools/seo-snapshot' },
        ]}
      />
      <div className="container-width max-w-5xl space-y-8">
        <div className="max-w-2xl space-y-3">
          <h1 className="text-3xl sm:text-5xl font-bold tracking-[-0.04em] text-[#F8FAFC]">
            Technical SEO &amp; <span className="aurora-text">AI Brand Snapshot</span>
          </h1>
          <p className="text-sm sm:text-base text-[#94A3B8]">
            Instant deterministic SEO checks with zero LLM spend — plus an opt-in sampled check of
            how free AI models mention your brand.
          </p>
        </div>
        <SeoSnapshotStudio />
      </div>
    </div>
  );
}
