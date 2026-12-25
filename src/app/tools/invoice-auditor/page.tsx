import type { Metadata } from 'next';
import { BreadcrumbJsonLd } from '@/components/seo/JsonLd';
import InvoiceAuditorStudio from '@/components/features/tools/InvoiceAuditorStudio';
import { EnterpriseEyebrow, StudioMark } from '@/components/ui/EnterpriseUI';
import { generatePageMetadata } from '@/lib/seo/pageSeo';

export const metadata: Metadata = generatePageMetadata({
  title: 'Private Invoice & Spend Auditor — Browser-Only Analysis',
  description:
    'Audit expense CSVs privately inside your browser for duplicate charges, price spikes, and recurring spend — zero files leave your device.',
  pathname: '/tools/invoice-auditor',
});

export default function InvoiceAuditorPage() {
  return (
    <div className="pt-28 pb-24 px-5 min-h-[85vh]">
      <BreadcrumbJsonLd
        items={[
          { name: 'Home', href: '/' },
          { name: 'AI Tools', href: '/tools' },
          { name: 'Invoice Auditor', href: '/tools/invoice-auditor' },
        ]}
      />
      <div className="container-width max-w-5xl space-y-8">
        <div className="max-w-2xl space-y-3.5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl border border-slate-900/[0.1] bg-[#F8FAFC] flex items-center justify-center shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]">
              <StudioMark kind="invoice" className="w-6 h-6" />
            </div>
            <EnterpriseEyebrow label="Finance Operations" tone="emerald" />
          </div>
          <h1 className="text-3xl sm:text-5xl font-bold tracking-[-0.04em] text-[#0F172A]">
            Private <span className="aurora-text">Invoice &amp; Spend Auditor</span>
          </h1>
          <p className="text-sm sm:text-base text-[#475569]">
            Spot duplicate invoices, vendor price spikes, and recurring spend right in your browser
            with complete privacy.
          </p>
        </div>
        <InvoiceAuditorStudio />
      </div>
    </div>
  );
}
