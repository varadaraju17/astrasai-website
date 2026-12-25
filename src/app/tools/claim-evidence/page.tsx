import type { Metadata } from 'next';
import { BreadcrumbJsonLd } from '@/components/seo/JsonLd';
import ClaimEvidenceStudio from '@/components/features/tools/ClaimEvidenceStudio';
import { EnterpriseEyebrow, StudioMark } from '@/components/ui/EnterpriseUI';
import { generatePageMetadata } from '@/lib/seo/pageSeo';

export const metadata: Metadata = generatePageMetadata({
  title: 'Claim Evidence Kit — Exact Quotes & Verification Links',
  description:
    'Extract exact quoted claims, framing signals, and clickable primary-source verification links from pasted text or transcripts right in your browser.',
  pathname: '/tools/claim-evidence',
});

export default function ClaimEvidencePage() {
  return (
    <div className="pt-28 pb-24 px-5 min-h-[85vh]">
      <BreadcrumbJsonLd
        items={[
          { name: 'Home', href: '/' },
          { name: 'AI Tools', href: '/tools' },
          { name: 'Claim Evidence Kit', href: '/tools/claim-evidence' },
        ]}
      />
      <div className="container-width max-w-5xl space-y-8">
        <div className="max-w-2xl space-y-3.5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl border border-slate-900/[0.1] bg-[#F8FAFC] flex items-center justify-center shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]">
              <StudioMark kind="evidence" className="w-6 h-6" />
            </div>
            <EnterpriseEyebrow label="Research & Verification" tone="amber" />
          </div>
          <h1 className="text-3xl sm:text-5xl font-bold tracking-[-0.04em] text-[#0F172A]">
            Claim <span className="aurora-text">Evidence Kit</span>
          </h1>
          <p className="text-sm sm:text-base text-[#475569]">
            Pull verbatim checkable quotes and primary-source verification links locally — keeping
            observations strictly separate from factual conclusions.
          </p>
        </div>
        <ClaimEvidenceStudio />
      </div>
    </div>
  );
}
