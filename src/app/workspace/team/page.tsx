import { WorkspaceShell } from '@/components/layout/WorkspaceShell';
import { TeamManagementView } from '@/components/features/workspace/TeamManagementView';
import { generatePageMetadata } from '@/lib/seo/pageSeo';

export const metadata = generatePageMetadata({
  title: 'Team Management & RBAC',
  description:
    'Create enterprise workspaces, manage owner/admin/editor/viewer roles, and inspect tamper-evident SHA-256 audit logs.',
  pathname: '/workspace/team',
});

export default function TeamManagementPage() {
  return (
    <WorkspaceShell
      activeId="team-management"
      title="Team Management & RBAC"
      subtitle="Multi-tenant workspaces, verified member roles (owner / admin / editor / viewer), and hash-chained audit logs."
    >
      <TeamManagementView />
    </WorkspaceShell>
  );
}
