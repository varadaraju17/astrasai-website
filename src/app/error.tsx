'use client';

import * as Sentry from '@sentry/nextjs';
import React, { useEffect } from 'react';
import Link from 'next/link';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    Sentry.captureException(error);
    console.error('Unhandled page error:', error.message);
  }, [error]);

  return (
    <div className="min-h-screen bg-[#05070E] text-[#F5F7FB] flex items-center justify-center px-5">
      <div className="max-w-lg text-center space-y-6 p-10 rounded-[28px] border border-white/[0.08] bg-[#0B101C]">
        <p className="text-xs font-mono uppercase tracking-[0.2em] text-[#60A5FA]">
          Something went wrong
        </p>
        <h1 className="text-3xl sm:text-4xl font-bold tracking-[-0.03em]">
          Unexpected error
        </h1>
        <p className="text-sm text-[#94A3B8] leading-relaxed">
          We hit a snag loading this page. Try again or head back to the homepage.
        </p>
        <div className="pt-2 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={reset}
            className="aurora-btn px-6 py-3 rounded-full text-sm font-semibold"
          >
            Try Again
          </button>
          <Link
            href="/"
            className="px-6 py-3 rounded-full border border-white/[0.14] text-[#F5F7FB] hover:border-[#60A5FA]/50 text-sm font-medium transition-colors"
          >
            Back Home
          </Link>
        </div>
      </div>
    </div>
  );
}
