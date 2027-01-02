import { PageSkeleton } from '@/components/ui/PageSkeleton';

export default function WorkspaceLoading() {
  return (
    <div className="flex min-h-screen w-full bg-[#F2F6F8] dark:bg-[#06161D]">
      <div className="hidden w-[248px] shrink-0 border-r border-[#07212B]/10 bg-white/95 dark:border-white/10 dark:bg-[#081C24] lg:block" />
      <div className="flex flex-1 flex-col">
        <div className="h-14 border-b border-[#07212B]/10 bg-white/85 dark:border-white/10 dark:bg-[#081C24]/90" />
        <div className="mx-auto w-full max-w-[1360px] px-4 py-8 sm:px-6 lg:px-8">
          <PageSkeleton cards={6} label="Loading workspace" />
        </div>
      </div>
    </div>
  );
}
