import type { Metadata } from 'next';
import { BreadcrumbJsonLd } from '@/components/seo/JsonLd';
import Breadcrumb from '@/components/ui/Breadcrumb';
import MarketingStudioView from '@/components/features/tools/MarketingStudioView';
import { EnterpriseEyebrow } from '@/components/ui/EnterpriseUI';

const domain = 'https://astrasai.in';

export const metadata: Metadata = {
  title: 'Creative & Marketing Studio',
  description:
    'Design Instagram posts, ad banners, Stories, campaign kits, conversion funnels, ad copy, and 30-day content calendars in one workspace.',
  alternates: { canonical: `${domain}/tools/marketing-studio` },
};

export default function MarketingStudioPage() {
  return (
    <div className="min-h-screen text-[#0F172A] pt-32 pb-24 px-5 md:px-8 relative overflow-hidden">
      <BreadcrumbJsonLd
        items={[
          { name: 'Home', href: '/' },
          { name: 'AI Tools', href: '/tools' },
          { name: 'Creative & Marketing Studio', href: '/tools/marketing-studio' },
        ]}
      />
      <div className="max-w-7xl mx-auto relative z-10 space-y-8">
        <div className="space-y-4 max-w-3xl">
          <Breadcrumb
            items={[
              { label: 'Home', href: '/' },
              { label: 'AI Tools', href: '/tools' },
              { label: 'Creative & Marketing Studio' },
            ]}
          />
          <EnterpriseEyebrow label="Growth & Creative Suite" />
          <h1 className="text-4xl sm:text-5xl font-bold tracking-tight leading-[1.08]">
            Creative &amp;{' '}
            <span className="bg-gradient-to-r from-[#93C5FD] via-cyan-200 to-indigo-300 bg-clip-text text-transparent">
              Marketing Studio
            </span>
          </h1>
          <p className="text-base text-[#475569] leading-relaxed">
            Design Instagram posters, feed ads, Stories, and web banners — plus build campaigns,
            funnels, ad copy, and 30-day content calendars exported to PDF, Excel, or PowerPoint.
          </p>
        </div>
        <MarketingStudioView />
      </div>
    </div>
  );
}
