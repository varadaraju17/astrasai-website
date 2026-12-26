import { WorkspaceShell } from '@/components/layout/WorkspaceShell';
import { PlaygroundView } from '@/components/features/playground/PlaygroundView';
import { generatePageMetadata } from '@/lib/seo/pageSeo';

export const metadata = generatePageMetadata({
  title: 'Universal AI Playground | Astras AI',
  description:
    'Compare free-tier LLM models side by side with system prompts, temperature/top-p controls, structured JSON mode, privacy gating, and latency/token tracking.',
  pathname: '/workspace/playground',
});

export default function PlaygroundPage() {
  return (
    <WorkspaceShell
      activeId="playground"
      title="Universal AI Playground"
      subtitle="Free-only multi-model comparison routed through the centralized LLM Gateway with confidential-data blocking."
    >
      <PlaygroundView />
    </WorkspaceShell>
  );
}
