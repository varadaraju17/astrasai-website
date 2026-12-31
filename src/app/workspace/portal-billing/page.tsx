import { WorkspaceShell } from '@/components/layout/WorkspaceShell';
import { PortalBillingView } from '@/components/features/portal/PortalBillingView';
import { generatePageMetadata } from '@/lib/seo/pageSeo';

export const metadata = generatePageMetadata({
  title: 'White-Label Portal & SaaS Plans',
  description:
    'Preview per-tenant white-label portal branding and review illustrative SaaS plan entitlements (billing disabled in dev mode).',
  pathname: '/workspace/portal-billing',
});

export default function PortalBillingPage() {
  return (
    <WorkspaceShell
      activeId="team-management"
      title="White-Label Portal & SaaS Plans"
      subtitle="Strict hex-validated tenant branding preview and illustrative SaaS tier entitlements (no live charges enabled)."
    >
      <PortalBillingView />
    </WorkspaceShell>
  );
}
