import type { Metadata } from 'next';
import { BreadcrumbJsonLd } from '@/components/seo/JsonLd';
import { ToolsDirectoryClient } from '@/components/features/tools/ToolsDirectoryClient';
import { generatePageMetadata } from '@/lib/seo/pageSeo';

export const metadata: Metadata = generatePageMetadata({
  title: 'Astras AI Lab — Enterprise AI Workspaces',
  description:
    'Explore the Astras AI product suite: Unified AI Agent Hub, Live Website Builder, Document Studio, SEO & Brand Snapshot, Voice Studio, Invoice Auditor, and Claim Evidence Kit.',
  pathname: '/tools',
});

export default function ToolsPage() {
  return (
    <div className="canvas-teal grid-blueprint min-h-[85vh] px-5 pb-20 pt-24 dark:bg-[#06161D]">
      <BreadcrumbJsonLd
        items={[
          { name: 'Home', href: '/' },
          { name: 'AI Tools', href: '/tools' },
        ]}
      />
      <ToolsDirectoryClient />
    </div>
  );
}
