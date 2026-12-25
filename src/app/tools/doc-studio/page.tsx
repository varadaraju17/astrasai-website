import type { Metadata } from 'next';
import { BreadcrumbJsonLd } from '@/components/seo/JsonLd';
import DocStudioView from '@/components/features/tools/DocStudioView';
import { EnterpriseEyebrow, StudioMark } from '@/components/ui/EnterpriseUI';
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
        <div className="max-w-2xl space-y-3.5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl border border-slate-900/[0.1] bg-[#F8FAFC] flex items-center justify-center shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]">
              <StudioMark kind="docs" className="w-6 h-6" />
            </div>
            <EnterpriseEyebrow label="Document Intelligence" tone="rose" />
          </div>
          <h1 className="text-3xl sm:text-5xl font-bold tracking-[-0.04em] text-[#0F172A]">
            Astras <span className="aurora-text">Document Studio</span>
          </h1>
          <p className="text-sm sm:text-base text-[#475569] leading-relaxed">
            Turn notes, CSV data, or uploaded images into polished PDF, Excel, Word, PowerPoint,
            and Markdown documents in seconds.
          </p>
        </div>
        <DocStudioView />
      </div>
    </div>
  );
}
