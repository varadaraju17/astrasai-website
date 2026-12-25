import type { Metadata } from 'next';
import { BreadcrumbJsonLd } from '@/components/seo/JsonLd';
import UrlInspectorView from '@/components/features/tools/UrlInspectorView';
import { EnterpriseEyebrow, StudioMark } from '@/components/ui/EnterpriseUI';
import { generatePageMetadata } from '@/lib/seo/pageSeo';

export const metadata: Metadata = generatePageMetadata({
  title: 'URL Inspector — Extract Titles, Headings, Nav & Colors',
  description:
    'Inspect any public webpage to extract its title, meta description, heading outline, navigation links, color palette, and main copy.',
  pathname: '/tools/url-inspector',
});

export default function UrlInspectorPage() {
  return (
    <div className="pt-28 pb-24 px-5 min-h-[85vh]">
      <BreadcrumbJsonLd
        items={[
          { name: 'Home', href: '/' },
          { name: 'AI Tools', href: '/tools' },
          { name: 'URL Inspector', href: '/tools/url-inspector' },
        ]}
      />
      <div className="container-width max-w-6xl space-y-8">
        <div className="max-w-2xl space-y-3.5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl border border-slate-900/[0.1] bg-[#F8FAFC] flex items-center justify-center shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]">
              <StudioMark kind="brand" className="w-6 h-6" />
            </div>
            <EnterpriseEyebrow label="Web Intelligence" tone="cyan" />
          </div>
          <h1 className="text-3xl sm:text-5xl font-bold tracking-[-0.04em] text-[#0F172A]">
            Astras <span className="aurora-text">URL Inspector</span>
          </h1>
          <p className="text-sm sm:text-base text-[#475569] leading-relaxed">
            Pull structured metadata, headings, navigation items, and brand color palettes from any
            public webpage before redesigning or auditing it.
          </p>
        </div>
        <UrlInspectorView />
      </div>
    </div>
  );
}
