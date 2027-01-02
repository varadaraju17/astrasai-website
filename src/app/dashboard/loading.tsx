import { PageSkeleton } from '@/components/ui/PageSkeleton';

export default function DashboardLoading() {
  return (
    <div className="canvas-teal grid-blueprint min-h-[85vh] px-5 pb-20 pt-24 dark:bg-[#06161D]">
      <div className="container-width max-w-5xl">
        <PageSkeleton cards={4} label="Loading dashboard" />
      </div>
    </div>
  );
}
