import dynamic from 'next/dynamic';
import { PageSkeleton } from '@/components/ui/PageSkeleton';
import { WorkspaceShell } from '@/components/layout/WorkspaceShell';
import { generatePageMetadata } from '@/lib/seo/pageSeo';

const ObservabilityView = dynamic(
  () =>
    import('@/components/features/governance/ObservabilityView').then(
      (mod) => mod.ObservabilityView
    ),
  { loading: () => <PageSkeleton cards={6} label="Loading Observability" /> }
);

export const metadata = generatePageMetadata({
  title: 'AI Observability & FinOps',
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
