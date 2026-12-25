import type { Metadata } from 'next';
import { BreadcrumbJsonLd } from '@/components/seo/JsonLd';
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
    <div className="pt-28 pb-24 px-5 min-h-[85vh]">
      <BreadcrumbJsonLd
        items={[
          { name: 'Home', href: '/' },
          { name: 'AI Tools', href: '/tools' },
          { name: 'Document Studio', href: '/tools/doc-studio' },
        ]}
      />
      <div className="container-width max-w-6xl space-y-8">
        <div className="max-w-2xl space-y-3">
          <h1 className="text-3xl sm:text-5xl font-bold tracking-[-0.04em] text-[#F8FAFC]">
            Astras <span className="aurora-text">Document Studio</span>
          </h1>
          <p className="text-sm sm:text-base text-[#94A3B8] leading-relaxed">
            Turn notes, CSV data, or uploaded images into polished PDF, Excel, Word, PowerPoint,
            and Markdown documents in seconds.
          </p>
        </div>
        <DocStudioView />
      </div>
    </div>
  );
}
