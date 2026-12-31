import { WorkspaceShell } from '@/components/layout/WorkspaceShell';
import { SupportIntelligenceView } from '@/components/features/support/SupportIntelligenceView';
import { generatePageMetadata } from '@/lib/seo/pageSeo';

export const metadata = generatePageMetadata({
  title: 'Astras Support Intelligence',
  description:
    'Monitor deployed RAG support widgets, triage unanswered inquiries and human handoffs, and export zero-token FAQ gap drafts.',
  pathname: '/workspace/support',
});

export default function SupportIntelligencePage() {
  return (
    <WorkspaceShell
      activeId="knowledge-hub"
      title="Astras Support Intelligence"
      subtitle="Deployed support widgets, unanswered & lead follow-up inbox, and deterministic FAQ gap suggestions with Markdown export."
    >
      <SupportIntelligenceView />
    </WorkspaceShell>
  );
}
