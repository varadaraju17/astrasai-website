import type { Metadata } from 'next';
import { BreadcrumbJsonLd } from '@/components/seo/JsonLd';
import InvoiceAuditorStudio from '@/components/features/tools/InvoiceAuditorStudio';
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
        <div className="max-w-2xl space-y-3">
          <h1 className="text-3xl sm:text-5xl font-bold tracking-[-0.04em] text-[#F8FAFC]">
            Private <span className="aurora-text">Invoice &amp; Spend Auditor</span>
          </h1>
          <p className="text-sm sm:text-base text-[#94A3B8]">
            Spot duplicate invoices, vendor price spikes, and recurring spend right in your browser
            with complete privacy.
          </p>
        </div>
        <InvoiceAuditorStudio />
      </div>
    </div>
  );
}
