import { PageSkeleton } from '@/components/ui/PageSkeleton';

export default function ToolsLoading() {
  return (
    <div className="canvas-teal grid-blueprint min-h-[85vh] px-5 pb-20 pt-24 dark:bg-[#06161D]">
      <div className="container-width max-w-6xl">
        <PageSkeleton cards={6} label="Loading AI tools" />
      </div>
    </div>
  );
}
