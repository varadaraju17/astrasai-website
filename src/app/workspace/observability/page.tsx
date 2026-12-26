import { WorkspaceShell } from '@/components/layout/WorkspaceShell';
import { ObservabilityView } from '@/components/features/governance/ObservabilityView';
import { generatePageMetadata } from '@/lib/seo/pageSeo';

export const metadata = generatePageMetadata({
  title: 'AI Observability & FinOps | Astras AI',
  description:
    'Live server-side telemetry showing free-tier utilization, distributed Redis/QStash status, and strict ₹0 spend enforcement.',
  pathname: '/workspace/observability',
});

export default function ObservabilityPage() {
  return (
    <WorkspaceShell
      activeId="observability"
      title="AI Observability & FinOps"
      subtitle="Actual provider budget counters and infrastructure status — zero hardcoded metrics."
    >
      <ObservabilityView />
    </WorkspaceShell>
  );
}
