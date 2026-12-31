import { WorkspaceShell } from '@/components/layout/WorkspaceShell';
import { AgentActivityCenterView } from '@/components/features/runs/AgentActivityCenterView';
import { generatePageMetadata } from '@/lib/seo/pageSeo';

export const metadata = generatePageMetadata({
  title: 'AI Agent Activity Center',
  description:
    'Monitor agent and workflow runs, inspect execution timelines, track free-tier tokens and providers, and approve, cancel, resume, or retry tasks.',
  pathname: '/workspace/runs',
});

export default function AgentRunsPage() {
  return (
    <WorkspaceShell
      activeId="agent-studio"
      title="AI Agent Activity Center"
      subtitle="Live execution history, checkpoints, free-tier provider/token tracking, and approve, cancel, resume, or retry controls."
    >
      <AgentActivityCenterView />
    </WorkspaceShell>
  );
}
