import type { Metadata } from 'next';
import { BreadcrumbJsonLd } from '@/components/seo/JsonLd';
import ClaimEvidenceStudio from '@/components/features/tools/ClaimEvidenceStudio';
import StudioShell from '@/components/features/tools/StudioShell';
import { generatePageMetadata } from '@/lib/seo/pageSeo';

export const metadata: Metadata = generatePageMetadata({
  title: 'Claim Evidence Kit — Exact Quotes & Verification Links',
  description:
    'Extract exact quoted claims, framing signals, and clickable primary-source verification links from pasted text or transcripts right in your browser.',
  pathname: '/tools/claim-evidence',
});

export default function ClaimEvidencePage() {
  return (
    <>
      <BreadcrumbJsonLd
        items={[
          { name: 'Home', href: '/' },
          { name: 'AI Tools', href: '/tools' },
          { name: 'Claim Evidence Kit', href: '/tools/claim-evidence' },
        ]}
      />
      <StudioShell
        title="Claim Evidence Kit"
        kind="evidence"
        badge="Citations"
        badgeTone="zinc"
        subtitle="Verbatim quotes & source links"
      >
        <ClaimEvidenceStudio />
      </StudioShell>
    </>
  );
}
