import { WorkspaceShell } from '@/components/layout/WorkspaceShell';
import { EvaluationStudioView } from '@/components/features/governance/EvaluationStudioView';
import { generatePageMetadata } from '@/lib/seo/pageSeo';

export const metadata = generatePageMetadata({
  title: 'AI Evaluation Studio | Astras AI',
  description:
    'Deterministic zero-token golden dataset evaluation suite reporting Hit Rate@5, Recall, MRR, nDCG@5, and Context Precision.',
  pathname: '/workspace/evals',
});

export default function EvalsPage() {
  return (
    <WorkspaceShell
      activeId="evaluation-studio"
      title="AI Evaluation Studio"
      subtitle="Reproducible golden dataset retrieval benchmarks at zero LLM token cost."
    >
      <EvaluationStudioView />
    </WorkspaceShell>
  );
}
