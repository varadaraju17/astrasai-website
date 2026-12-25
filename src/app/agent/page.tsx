import type { Metadata } from 'next';
import { BreadcrumbJsonLd } from '@/components/seo/JsonLd';
import AgentWorkspace from '@/components/features/agent/AgentWorkspace';
import { generatePageMetadata } from '@/lib/seo/pageSeo';

export const metadata: Metadata = generatePageMetadata({
  title: 'Astras AI Agent Hub — One-Stop Command Workspace',
  description:
    'Run deterministic SEO audits, URL extraction, local invoice checks, document structuring, and claim evidence tools from one unified Astras AI workspace.',
  pathname: '/agent',
});

export default function AgentPage() {
  return (
    <div className="pt-28 pb-24 px-5 min-h-[85vh]">
      <BreadcrumbJsonLd
        items={[
          { name: 'Home', href: '/' },
          { name: 'AI Agent Hub', href: '/agent' },
        ]}
      />
      <div className="container-width max-w-6xl space-y-8">
        <div className="max-w-2xl space-y-3">
          <h1 className="text-3xl sm:text-5xl font-bold tracking-[-0.04em] text-[#F8FAFC]">
            One Agent. <span className="aurora-text">Every Astras Tool.</span>
          </h1>
          <p className="text-sm sm:text-base text-[#94A3B8] leading-relaxed">
            Deterministic zero-token routing connects your request directly to validated Astras AI
            skills and dedicated Studios.
          </p>
        </div>
        <AgentWorkspace />
      </div>
    </div>
  );
}
