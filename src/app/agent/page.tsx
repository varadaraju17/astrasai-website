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
      <div className="container-width max-w-6xl space-y-8">
        <div className="max-w-2xl space-y-3.5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl border border-white/[0.1] bg-[#090D19] flex items-center justify-center shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]">
              <StudioMark kind="agent" className="w-6 h-6" />
            </div>
            <EnterpriseEyebrow label="Unified Command Hub" tone="indigo" />
          </div>
          <h1 className="text-3xl sm:text-5xl font-bold tracking-[-0.04em] text-[#F8FAFC]">
            One Agent. <span className="aurora-text">Every Astras Tool.</span>
          </h1>
          <p className="text-sm sm:text-base text-[#94A3B8] leading-relaxed">
            One intelligent command hub that routes every request to the right Astras AI studio
            and returns structured, actionable results.
          </p>
        </div>
        <AgentWorkspace />
      </div>
    </div>
  );
}
