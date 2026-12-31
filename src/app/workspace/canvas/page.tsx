import { WorkspaceShell } from '@/components/layout/WorkspaceShell';
import { ArtifactCanvasView } from '@/components/features/canvas/ArtifactCanvasView';
import { generatePageMetadata } from '@/lib/seo/pageSeo';

export const metadata = generatePageMetadata({
  title: 'AI Artifact Canvas',
  description:
    'Edit documents, specs, and drafts with undo/redo, version snapshots, line diffs, and Markdown export.',
  pathname: '/workspace/canvas',
});

export default function CanvasPage() {
  return (
    <WorkspaceShell
      activeId="document-intelligence"
      title="AI Artifact Canvas"
      subtitle="Versioned editing workspace with undo/redo, restore snapshots, diff summary, and instant export."
    >
      <ArtifactCanvasView />
    </WorkspaceShell>
  );
}
