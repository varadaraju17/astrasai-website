import dynamic from 'next/dynamic';
import { PageSkeleton } from '@/components/ui/PageSkeleton';
import { WorkspaceShell } from '@/components/layout/WorkspaceShell';
import { generatePageMetadata } from '@/lib/seo/pageSeo';

const WorkflowStudioView = dynamic(
  () =>
    import('@/components/features/workflows/WorkflowStudioView').then(
      (mod) => mod.WorkflowStudioView
    ),
  { loading: () => <PageSkeleton cards={4} label="Loading Workflow Studio" /> }
);

export const metadata = generatePageMetadata({
  title: 'Visual Workflow Studio',
  description:
    'Design and run validated AI automation DAGs with 16 node types, retries, idempotency, human-approval checkpoints, and per-node execution traces.',
  pathname: '/workspace/workflows',
});

export default function WorkflowsPage() {
  return (
    <WorkspaceShell
      activeId="workflow-studio"
      title="Visual Workflow Studio"
      subtitle="Drag-and-drop React Flow DAG builder with topological validation, retries/backoff, idempotency, and HITL checkpoints."
    >
      <WorkflowStudioView />
    </WorkspaceShell>
  );
}
