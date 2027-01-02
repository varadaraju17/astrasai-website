import dynamic from 'next/dynamic';
import { PageSkeleton } from '@/components/ui/PageSkeleton';
import { WorkspaceShell } from '@/components/layout/WorkspaceShell';
import { generatePageMetadata } from '@/lib/seo/pageSeo';

const ArtifactCanvasView = dynamic(
  () =>
    import('@/components/features/canvas/ArtifactCanvasView').then((mod) => mod.ArtifactCanvasView),
  { loading: () => <PageSkeleton cards={4} label="Loading Artifact Canvas" /> }
);

export const metadata = generatePageMetadata({
  title: 'AI Artifact Canvas',
  description:
    'Edit documents, specs, and drafts with undo/redo, version snapshots, line diffs, and Markdown export.',
  pathname: '/workspace/canvas',
});

export default function CanvasPage() {
  return (
    <WorkspaceShell
      activeId="canvas"
      title="AI Artifact Canvas"
      subtitle="Versioned editing workspace with undo/redo, restore snapshots, diff summary, and instant export."
    >
      <ArtifactCanvasView />
    </WorkspaceShell>
  );
}
