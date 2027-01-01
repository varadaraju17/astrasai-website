import { WorkspaceShell } from '@/components/layout/WorkspaceShell';
import { MultilingualAssistantView } from '@/components/features/multilingual/MultilingualAssistantView';
import { generatePageMetadata } from '@/lib/seo/pageSeo';

export const metadata = generatePageMetadata({
  title: 'Multilingual AI Assistant',
  description:
    '0-token script detection and system prompt routing for English, Hindi, Kannada, Telugu, and Tamil.',
  pathname: '/workspace/multilingual',
});

export default function MultilingualPage() {
  return (
    <WorkspaceShell
      activeId="multilingual"
      title="Multilingual AI Assistant"
      subtitle="Configure regional language routing and mixed-language replies for English, Hindi, Kannada, Telugu, and Tamil."
    >
      <MultilingualAssistantView />
    </WorkspaceShell>
  );
}
