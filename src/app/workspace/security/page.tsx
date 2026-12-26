import { WorkspaceShell } from '@/components/layout/WorkspaceShell';
import { SecurityLabView } from '@/components/features/governance/SecurityLabView';
import { generatePageMetadata } from '@/lib/seo/pageSeo';

export const metadata = generatePageMetadata({
  title: 'AI Security Lab | Astras AI',
  description:
    'OWASP LLM Top 10 risk matrix, deterministic zero-token red-team checks, prompt-injection scanner, and PII redaction sandbox.',
  pathname: '/workspace/security',
});

export default function SecurityLabPage() {
  return (
    <WorkspaceShell
      activeId="security-lab"
      title="AI Security & Governance Lab"
      subtitle="Defense-in-depth checks exercising real runtime guards (prompt injection, PII masking, free-only lock, and confidential routing)."
    >
      <SecurityLabView />
    </WorkspaceShell>
  );
}
