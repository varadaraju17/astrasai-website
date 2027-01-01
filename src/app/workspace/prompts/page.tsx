import { WorkspaceShell } from '@/components/layout/WorkspaceShell';
import { PromptLibraryView } from '@/components/features/prompts/PromptLibraryView';
import { generatePageMetadata } from '@/lib/seo/pageSeo';

export const metadata = generatePageMetadata({
  title: 'Shared Prompt Library',
  description:
    'Reusable prompt templates with variable substitution, categories, and workspace sharing at ₹0 extra cost.',
  pathname: '/workspace/prompts',
});

export default function PromptsPage() {
  return (
    <WorkspaceShell
      activeId="prompts"
      title="Shared Prompt Library"
      subtitle="Reusable team prompts with {{variable}} interpolation and tenant-isolated storage."
    >
      <PromptLibraryView />
    </WorkspaceShell>
  );
}
