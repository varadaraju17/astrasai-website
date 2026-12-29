import type { Metadata } from 'next';
import { BreadcrumbJsonLd } from '@/components/seo/JsonLd';
import AgentWorkspace from '@/components/features/agent/AgentWorkspace';
import { generatePageMetadata } from '@/lib/seo/pageSeo';

export const metadata: Metadata = generatePageMetadata({
  title: 'Astras AI Agent Hub — Unified AI Workspace',
  description:
    'Run technical SEO audits, webpage snapshots, private invoice reviews, document structuring, and claim verification from one Astras AI workspace.',
  pathname: '/agent',
});

export default function AgentPage() {
  return (
    <div className="h-[100dvh] pt-[60px] canvas-teal dark:bg-[#071921] overflow-hidden">
      <BreadcrumbJsonLd
        items={[
          { name: 'Home', href: '/' },
          { name: 'AI Agent Hub', href: '/agent' },
        ]}
      />
      <AgentWorkspace />
    </div>
  );
}
