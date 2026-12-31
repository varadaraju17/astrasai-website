import { WorkspaceShell } from '@/components/layout/WorkspaceShell';
import { AutomationsSyncView } from '@/components/features/automations/AutomationsSyncView';
import { generatePageMetadata } from '@/lib/seo/pageSeo';

export const metadata = generatePageMetadata({
  title: 'Scheduled Automations & Auto-Sync',
  description:
    'Validate cron schedules for recurring workflows and inspect ₹0-ready vs OAuth knowledge sync connectors.',
  pathname: '/workspace/automations',
});

export default function AutomationsPage() {
  return (
    <WorkspaceShell
      activeId="workflow-studio"
      title="Scheduled Automations & Auto-Sync"
      subtitle="Plan cron-triggered workflows and inspect zero-cost vs OAuth-gated knowledge sync connectors."
    >
      <AutomationsSyncView />
    </WorkspaceShell>
  );
}
