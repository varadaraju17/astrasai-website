import { WorkspaceShell } from '@/components/layout/WorkspaceShell';
import { ProjectsHubView } from '@/components/features/projects/ProjectsHubView';
import { generatePageMetadata } from '@/lib/seo/pageSeo';

export const metadata = generatePageMetadata({
  title: 'Connected Projects',
  description:
    'Organize conversations, knowledge, AI agents, workflows, and generated documents inside unified project workspaces.',
  pathname: '/workspace/projects',
});

export default function ProjectsPage() {
  return (
    <WorkspaceShell
      activeId="projects"
      title="Connected Projects"
      subtitle="Group conversations, knowledge, agents, workflows, and document tools into persistent project workspaces."
    >
      <ProjectsHubView />
    </WorkspaceShell>
  );
}
