import React from 'react';

interface PageSkeletonProps {
  cards?: number;
  label?: string;
}

/**
 * Reusable Aurora Porcelain / dark-mode skeleton placeholder that reserves layout
 * geometry to prevent cumulative layout shift (CLS) during route & chunk loading.
 */
export function PageSkeleton({ cards = 6, label = 'Loading content' }: PageSkeletonProps) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label={label}
      className="space-y-6 animate-pulse motion-reduce:animate-none"
    >
      <div className="space-y-2">
        <div className="h-7 w-56 rounded-xl bg-[#07212B]/10 dark:bg-white/10" />
        <div className="h-4 w-80 max-w-full rounded-lg bg-[#07212B]/[0.07] dark:bg-white/[0.07]" />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: cards }).map((_, idx) => (
          <div
            key={idx}
            className="h-36 rounded-2xl border border-[#07212B]/10 bg-white/70 p-5 dark:border-white/10 dark:bg-[#0B232E]/70 space-y-3"
          >
            <div className="h-4 w-24 rounded-full bg-[#0C7C92]/15 dark:bg-[#22D3EE]/15" />
            <div className="h-5 w-3/4 rounded-lg bg-[#07212B]/10 dark:bg-white/10" />
            <div className="h-3.5 w-full rounded-md bg-[#07212B]/[0.07] dark:bg-white/[0.07]" />
          </div>
        ))}
      </div>
      <span className="sr-only">{label}…</span>
    </div>
  );
}
