import { WorkspaceShell } from '@/components/layout/WorkspaceShell';
import { UnifiedChatView } from '@/components/features/workspace/UnifiedChatView';
import { generatePageMetadata } from '@/lib/seo/pageSeo';

export const metadata = generatePageMetadata({
  title: 'Unified AI Chat',
  description:
    'Project-scoped conversational workspace wired to Astras Brain, free-tier gateway models, Markdown export, and explicit-consent memory.',
  pathname: '/workspace/chat',
});

export default function WorkspaceChatPage() {
  return (
    <WorkspaceShell
      activeId="ai-chat"
      title="Unified AI Chat"
      subtitle="Project & conversation threads with Chat/Brain mode switching, AbortController stop, Markdown export, and explicit-consent memory."
    >
      <UnifiedChatView />
    </WorkspaceShell>
  );
}
