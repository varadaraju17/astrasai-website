import type { Metadata } from 'next';
import { BreadcrumbJsonLd } from '@/components/seo/JsonLd';
import StudioShell from '@/components/features/tools/StudioShell';
import ShieldPlayground from '@/components/features/shield/ShieldPlayground';
import { generatePageMetadata } from '@/lib/seo/pageSeo';

export const metadata: Metadata = generatePageMetadata({
  title: 'Astras AI Shield — Local India PII Detector',
  description:
    'Test deterministic DPDP-aligned detection and redaction for Aadhaar, PAN, GSTIN, UPI, phones, emails, OTPs, and API keys entirely in your browser with zero network calls.',
  pathname: '/tools/pii-detector',
});

export default function PiiDetectorPage() {
  return (
    <StudioShell
      title="Astras AI Shield — PII Detector"
      kind="evidence"
      badge="100% Local"
      badgeTone="emerald"
      subtitle="Zero-LLM Indian PII & secret redaction"
    >
      <BreadcrumbJsonLd
        items={[
          { name: 'Home', href: '/' },
          { name: 'AI Tools', href: '/tools' },
          { name: 'Shield PII Detector', href: '/tools/pii-detector' },
        ]}
      />
      <ShieldPlayground />
    </StudioShell>
  );
}
