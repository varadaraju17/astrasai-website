import type { Metadata } from 'next';
import { BreadcrumbJsonLd } from '@/components/seo/JsonLd';
import StudioShell from '@/components/features/tools/StudioShell';
import RagSandboxView from '@/components/features/tools/RagSandboxView';
import { generatePageMetadata } from '@/lib/seo/pageSeo';

export const metadata: Metadata = generatePageMetadata({
  title: 'Custom RAG Chatbot Sandbox — Test Grounded AI Q&A',
  description:
    'Upload FAQs or product documentation privately in your browser to test a grounded AI support agent with exact source citations.',
  pathname: '/tools/rag-sandbox',
});

export default function RagSandboxPage() {
  return (
    <StudioShell
      title="RAG Knowledge Sandbox"
      kind="rag"
      subtitle="Grounded Q&A, citations, evals & embeddable widgets"
      badge="Private Index"
      badgeTone="emerald"
    >
      <BreadcrumbJsonLd
        items={[
          { name: 'Home', href: '/' },
          { name: 'AI Tools', href: '/tools' },
          { name: 'RAG Chatbot Sandbox', href: '/tools/rag-sandbox' },
        ]}
      />
      <RagSandboxView />
    </StudioShell>
  );
}
