import { WorkspaceShell } from '@/components/layout/WorkspaceShell';
import { SpreadsheetAnalystView } from '@/components/features/spreadsheet/SpreadsheetAnalystView';
import { generatePageMetadata } from '@/lib/seo/pageSeo';

export const metadata = generatePageMetadata({
  title: 'AI Spreadsheet Analyst',
  description:
    'Deterministic CSV analytics with numeric summaries, duplicate row detection, and overdue alerts at 0 LLM tokens.',
  pathname: '/workspace/spreadsheet',
});

export default function SpreadsheetPage() {
  return (
    <WorkspaceShell
      activeId="document-intelligence"
      title="AI Spreadsheet Analyst"
      subtitle="Deterministic numeric math, duplicate detection, and overdue invoice flags computed locally with 0 LLM tokens."
    >
      <SpreadsheetAnalystView />
    </WorkspaceShell>
  );
}
