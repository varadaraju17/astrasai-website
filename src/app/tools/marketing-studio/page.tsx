import type { Metadata } from 'next';
import { BreadcrumbJsonLd } from '@/components/seo/JsonLd';
import StudioShell from '@/components/features/tools/StudioShell';
import MarketingStudioView from '@/components/features/tools/MarketingStudioView';
import { generatePageMetadata } from '@/lib/seo/pageSeo';

export const metadata: Metadata = generatePageMetadata({
  title: 'Creative & Marketing Studio',
  description:
    'Design Instagram posts, ad banners, Stories, campaign kits, conversion funnels, ad copy, and 30-day content calendars in one workspace.',
  pathname: '/tools/marketing-studio',
});

export default function MarketingStudioPage() {
  return (
    <StudioShell
      title="Marketing & Poster Studio"
      kind="brand"
      subtitle="Canvas posters, ad copy, funnels & 30-day calendars"
      badge="Ready"
      badgeTone="emerald"
    >
      <BreadcrumbJsonLd
        items={[
          { name: 'Home', href: '/' },
          { name: 'AI Tools', href: '/tools' },
          { name: 'Creative & Marketing Studio', href: '/tools/marketing-studio' },
        ]}
      />
      <MarketingStudioView />
    </StudioShell>
  );
}
