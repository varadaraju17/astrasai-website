import type { Metadata } from 'next';
import { BreadcrumbJsonLd } from '@/components/seo/JsonLd';
import StudioShell from '@/components/features/tools/StudioShell';
import DocStudioView from '@/components/features/tools/DocStudioView';
import { generatePageMetadata } from '@/lib/seo/pageSeo';

export const metadata: Metadata = generatePageMetadata({
  title: 'Astras Document Studio — Notes & Images to PDF, Excel, Word & Slides',
  description:
    'Transform notes, spreadsheets, or images into clean, watermark-free PDF, Excel (.xlsx), Word (.docx), PowerPoint (.pptx), CSV, and Markdown files.',
  pathname: '/tools/doc-studio',
});

export default function DocStudioPage() {
  return (
    <StudioShell
      title="Document Studio"
      kind="docs"
      subtitle="Notes, CSVs & images to PDF, Excel, Word & Slides"
      badge="Watermark-free"
      badgeTone="zinc"
    >
      <BreadcrumbJsonLd
        items={[
          { name: 'Home', href: '/' },
          { name: 'AI Tools', href: '/tools' },
          { name: 'Document Studio', href: '/tools/doc-studio' },
        ]}
      />
      <DocStudioView />
    </StudioShell>
  );
}
