import type { Metadata } from 'next';
import { BreadcrumbJsonLd } from '@/components/seo/JsonLd';
import SeoSnapshotStudio from '@/components/features/tools/SeoSnapshotStudio';
import { EnterpriseEyebrow, StudioMark } from '@/components/ui/EnterpriseUI';
import { generatePageMetadata } from '@/lib/seo/pageSeo';

export const metadata: Metadata = generatePageMetadata({
  title: 'Technical SEO Checker & AI Brand Mention Snapshot',
  description:
    'Audit any public website for technical SEO health and check how leading AI assistants mention your brand across buyer-intent prompts.',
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
        <div className="max-w-2xl space-y-3.5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl border border-white/[0.1] bg-[#090D19] flex items-center justify-center shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]">
              <StudioMark kind="seo" className="w-6 h-6" />
            </div>
            <EnterpriseEyebrow label="Growth Intelligence" tone="emerald" />
          </div>
          <h1 className="text-3xl sm:text-5xl font-bold tracking-[-0.04em] text-[#F8FAFC]">
            Technical SEO &amp; <span className="aurora-text">AI Brand Snapshot</span>
          </h1>
          <p className="text-sm sm:text-base text-[#94A3B8] leading-relaxed">
            Audit on-page SEO fundamentals in seconds and see how leading AI assistants surface
            your brand.
          </p>
        </div>
        <SeoSnapshotStudio />
      </div>
    </div>
  );
}
