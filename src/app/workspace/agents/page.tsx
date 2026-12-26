import { WorkspaceShell } from '@/components/layout/WorkspaceShell';
import { AgentStudioView } from '@/components/features/agents/AgentStudioView';
import { generatePageMetadata } from '@/lib/seo/pageSeo';

export const metadata = generatePageMetadata({
  title: 'AI Agent Studio & MCP Hub | Astras AI',
  description:
    'Configure least-privilege AI agents from 10 templates, run bounded multi-agent orchestrations with HITL approvals, and inspect stateless MCP tools.',
  pathname: '/workspace/agents',
});

export default function AgentStudioPage() {
  return (
    <WorkspaceShell
      activeId="agent-studio"
      title="AI Agent Studio & MCP Hub"
      subtitle="Bounded orchestrator-worker execution (0-token workers first), context compaction, HITL approval gates, and stateless /api/mcp server."
    >
      <AgentStudioView />
    </WorkspaceShell>
  );
}
