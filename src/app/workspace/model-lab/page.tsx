import { WorkspaceShell } from '@/components/layout/WorkspaceShell';
import { ModelLabView } from '@/components/features/modelLab/ModelLabView';
import { generatePageMetadata } from '@/lib/seo/pageSeo';

export const metadata = generatePageMetadata({
  title: 'AI Model Engineering Lab | Astras AI',
  description:
    'Interactive tokenization preview, FP16/INT8/INT4 VRAM & KV cache estimator, GPU-vs-API FinOps calculator, and clearly labeled batching simulation.',
  pathname: '/workspace/model-lab',
});

export default function ModelLabPage() {
  return (
    <WorkspaceShell
      activeId="model-lab"
      title="AI Model Engineering Lab"
      subtitle="Transparent math calculators, clearly labeled simulations, and local Ollama / Docker Compose setup guides."
    >
      <ModelLabView />
    </WorkspaceShell>
  );
}
