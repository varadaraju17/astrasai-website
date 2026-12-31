import type { Metadata } from 'next';
import DpdpReadinessClient from '@/components/features/shield/DpdpReadinessClient';
import StudioShell from '@/components/features/tools/StudioShell';
import { BreadcrumbJsonLd } from '@/components/seo/JsonLd';
import { generatePageMetadata } from '@/lib/seo/pageSeo';

export const metadata: Metadata = generatePageMetadata({
  title: 'DPDP Rules 2025 Readiness Self-Check',
  description:
    'Interactive browser-local DPDP Rules 2025 engineering checklist covering notice, AI egress safeguards, 72-hour breach workflow, retention, and erasure.',
  pathname: '/tools/dpdp-readiness',
});

export default function DpdpReadinessPage() {
  return (
    <StudioShell
      title="DPDP Readiness Self-Check"
      kind="evidence"
      badge="100% Local"
      badgeTone="emerald"
      subtitle="Engineering checklist ahead of May 13, 2027"
    >
      <BreadcrumbJsonLd
        items={[
          { name: 'Home', href: '/' },
          { name: 'AI Tools', href: '/tools' },
          { name: 'DPDP Readiness Self-Check', href: '/tools/dpdp-readiness' },
        ]}
      />
      <DpdpReadinessClient />
    </StudioShell>
  );
}
