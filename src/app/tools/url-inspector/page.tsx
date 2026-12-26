import type { Metadata } from 'next';
import { BreadcrumbJsonLd } from '@/components/seo/JsonLd';
import UrlInspectorView from '@/components/features/tools/UrlInspectorView';
import StudioShell from '@/components/features/tools/StudioShell';
import { generatePageMetadata } from '@/lib/seo/pageSeo';

export const metadata: Metadata = generatePageMetadata({
  title: 'URL Inspector — Extract Titles, Headings, Nav & Colors',
  description:
    'Inspect any public webpage to extract its title, meta description, heading outline, navigation links, color palette, and main copy.',
  pathname: '/tools/url-inspector',
});

export default function UrlInspectorPage() {
  return (
    <>
      <BreadcrumbJsonLd
        items={[
          { name: 'Home', href: '/' },
          { name: 'AI Tools', href: '/tools' },
          { name: 'URL Inspector', href: '/tools/url-inspector' },
        ]}
      />
      <StudioShell
        title="URL Inspector"
        kind="brand"
        badge="Live"
        badgeTone="emerald"
        subtitle="Metadata, headings & brand tokens"
      >
        <UrlInspectorView />
      </StudioShell>
    </>
  );
}
