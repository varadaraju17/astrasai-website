import type { Metadata } from 'next';
import { BreadcrumbJsonLd } from '@/components/seo/JsonLd';
import SeoSnapshotStudio from '@/components/features/tools/SeoSnapshotStudio';
import StudioShell from '@/components/features/tools/StudioShell';
import { generatePageMetadata } from '@/lib/seo/pageSeo';

export const metadata: Metadata = generatePageMetadata({
  title: 'Technical SEO Checker & AI Brand Mention Snapshot',
  description:
    'Audit any public website for technical SEO health and check how leading AI assistants mention your brand across buyer-intent prompts.',
  pathname: '/tools/seo-snapshot',
});

export default function SeoSnapshotPage() {
  return (
    <>
      <BreadcrumbJsonLd
        items={[
          { name: 'Home', href: '/' },
          { name: 'AI Tools', href: '/tools' },
          { name: 'SEO & Brand Snapshot', href: '/tools/seo-snapshot' },
        ]}
      />
      <StudioShell
        title="SEO & Brand Snapshot"
        kind="seo"
        badge="10 checks"
        badgeTone="emerald"
        subtitle="On-page health & AI visibility"
      >
        <SeoSnapshotStudio />
      </StudioShell>
    </>
  );
}
