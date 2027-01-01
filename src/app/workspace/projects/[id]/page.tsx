import { Suspense } from 'react';
import { WorkspaceShell } from '@/components/layout/WorkspaceShell';
import { ProjectDetailView } from '@/components/features/projects/ProjectDetailView';
import { generatePageMetadata } from '@/lib/seo/pageSeo';

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return generatePageMetadata({
    title: `Project ${id.slice(0, 8)}`,
    description:
      'Unified project workspace connecting AI Chat, Knowledge Hub, Agent Studio, Workflows, and Document tools.',
    pathname: `/workspace/projects/${encodeURIComponent(id)}`,
  });
}

export default async function ProjectDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <WorkspaceShell
      activeId="projects"
      title="Project Workspace"
      subtitle="Connected conversations, workspace memories, AI agents, workflows, and document studio artifacts."
    >
      <Suspense
        fallback={
          <div className="rounded-2xl border border-[#07212B]/10 bg-white/80 p-6 text-sm text-[#4A6B78]">
            Loading project…
          </div>
        }
      >
        <ProjectDetailView projectId={id} />
      </Suspense>
    </WorkspaceShell>
  );
}
