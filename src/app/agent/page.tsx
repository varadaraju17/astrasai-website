import type { Metadata } from 'next';
import { BreadcrumbJsonLd } from '@/components/seo/JsonLd';
import AgentWorkspace from '@/components/features/agent/AgentWorkspace';
import { EnterpriseEyebrow, StudioMark } from '@/components/ui/EnterpriseUI';
import { generatePageMetadata } from '@/lib/seo/pageSeo';

export const metadata: Metadata = generatePageMetadata({
  title: 'Astras AI Agent Hub — Unified AI Workspace',
  description:
    'Run technical SEO audits, webpage snapshots, private invoice reviews, document structuring, and claim verification from one Astras AI workspace.',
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
      <div className="container-width max-w-6xl space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl border border-slate-900/[0.1] bg-[#F8FAFC] flex items-center justify-center shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]">
              <StudioMark kind="agent" className="w-5 h-5" />
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-[-0.03em] text-[#0F172A]">
              Astras <span className="aurora-text">AI Agent</span>
            </h1>
          </div>
          <EnterpriseEyebrow label="Unified Chat & Studios" tone="indigo" />
        </div>
        <AgentWorkspace />
      </div>
    </div>
  );
}
