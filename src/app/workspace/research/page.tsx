import { WorkspaceShell } from '@/components/layout/WorkspaceShell';
import { DeepResearchView } from '@/components/features/research/DeepResearchView';
import { generatePageMetadata } from '@/lib/seo/pageSeo';

export const metadata = generatePageMetadata({
  title: 'AI Deep Research',
  description:
    'Multi-source evidence comparison, contradiction detection, and cited report export with ₹0 search API cost.',
  pathname: '/workspace/research',
});

export default function ResearchPage() {
  return (
    <WorkspaceShell
      activeId="knowledge-hub"
      title="AI Deep Research"
      subtitle="Structured research plan, source conflict detector, and cited Markdown report builder (zero paid search APIs)."
    >
      <DeepResearchView />
    </WorkspaceShell>
  );
}
