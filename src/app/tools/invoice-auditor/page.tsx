import type { Metadata } from 'next';
import { BreadcrumbJsonLd } from '@/components/seo/JsonLd';
import InvoiceAuditorStudio from '@/components/features/tools/InvoiceAuditorStudio';
import StudioShell from '@/components/features/tools/StudioShell';
import { generatePageMetadata } from '@/lib/seo/pageSeo';

export const metadata: Metadata = generatePageMetadata({
  title: 'Private Invoice & Spend Auditor — Browser-Only Analysis',
  description:
    'Audit expense CSVs privately inside your browser for duplicate charges, price spikes, and recurring spend — zero files leave your device.',
  pathname: '/tools/invoice-auditor',
});

export default function InvoiceAuditorPage() {
  return (
    <>
      <BreadcrumbJsonLd
        items={[
          { name: 'Home', href: '/' },
          { name: 'AI Tools', href: '/tools' },
          { name: 'Invoice Auditor', href: '/tools/invoice-auditor' },
        ]}
      />
      <StudioShell
        title="Invoice & Spend Auditor"
        kind="invoice"
        badge="Private"
        badgeTone="emerald"
        subtitle="Browser-only CSV analysis"
      >
        <InvoiceAuditorStudio />
      </StudioShell>
    </>
  );
}
