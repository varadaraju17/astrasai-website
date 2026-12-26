import { WorkspaceShell } from '@/components/layout/WorkspaceShell';
import { WorkflowStudioView } from '@/components/features/workflows/WorkflowStudioView';
import { generatePageMetadata } from '@/lib/seo/pageSeo';

export const metadata = generatePageMetadata({
  title: 'Visual Workflow Studio | Astras AI',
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
