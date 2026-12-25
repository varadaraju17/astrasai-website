import type { Metadata } from 'next';
import { BreadcrumbJsonLd } from '@/components/seo/JsonLd';
import DocStudioView from '@/components/features/tools/DocStudioView';
import { generatePageMetadata } from '@/lib/seo/pageSeo';

export const metadata: Metadata = generatePageMetadata({
  title: 'AI Document Studio — Text & Image to PDF, Excel, Word & CSV',
  description:
    'Convert pasted text, CSV, or small images into clean PDF, Excel (.xlsx), Word (.docx), PowerPoint (.pptx), CSV, or Markdown downloads.',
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
      <div className="container-width max-w-5xl space-y-8">
        <div className="max-w-2xl space-y-3">
          <h1 className="text-3xl sm:text-5xl font-bold tracking-[-0.04em] text-[#F8FAFC]">
            Astras <span className="aurora-text">Document Studio</span>
          </h1>
          <p className="text-sm sm:text-base text-[#94A3B8]">
            Local zero-token CSV &amp; Markdown parsing plus optional consented AI extraction into
            watermark-free PDF, Excel, Word, and PowerPoint files.
          </p>
        </div>
        <DocStudioView />
      </div>
    </div>
  );
}
