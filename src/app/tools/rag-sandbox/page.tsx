import type { Metadata } from 'next';
import { BreadcrumbJsonLd } from '@/components/seo/JsonLd';
import RagSandboxView from '@/components/features/tools/RagSandboxView';
import { EnterpriseEyebrow, StudioMark } from '@/components/ui/EnterpriseUI';
import { generatePageMetadata } from '@/lib/seo/pageSeo';

export const metadata: Metadata = generatePageMetadata({
  title: 'Custom RAG Chatbot Sandbox — Test Grounded AI Q&A',
  description:
    'Upload FAQs or product documentation privately in your browser to test a grounded AI support agent with exact source citations.',
  pathname: '/tools/rag-sandbox',
});

export default function RagSandboxPage() {
  return (
    <div className="pt-28 pb-24 px-5 min-h-[85vh]">
      <BreadcrumbJsonLd
        items={[
          { name: 'Home', href: '/' },
          { name: 'AI Tools', href: '/tools' },
          { name: 'RAG Chatbot Sandbox', href: '/tools/rag-sandbox' },
        ]}
      />
      <div className="container-width max-w-6xl space-y-8">
        <div className="max-w-2xl space-y-3.5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl border border-slate-900/[0.1] bg-[#F8FAFC] flex items-center justify-center shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]">
              <StudioMark kind="rag" className="w-6 h-6" />
            </div>
            <EnterpriseEyebrow label="Enterprise Knowledge AI" tone="violet" />
          </div>
          <h1 className="text-3xl sm:text-5xl font-bold tracking-[-0.04em] text-[#0F172A]">
            Custom RAG <span className="aurora-text">Chatbot Sandbox</span>
          </h1>
          <p className="text-sm sm:text-base text-[#475569] leading-relaxed">
            Test a document-grounded support agent against your FAQs or product docs with live
            source chunk inspection and inline citations.
          </p>
        </div>
        <RagSandboxView />
      </div>
    </div>
  );
}
