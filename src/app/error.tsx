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
    <div className="min-h-screen bg-white text-[#0F172A] flex items-center justify-center px-5">
      <div className="max-w-lg text-center space-y-6 p-10 rounded-[28px] border border-slate-900/[0.08] bg-[#F3F5FA]">
        <p className="text-xs font-mono uppercase tracking-[0.2em] text-[#2563EB]">
          Something went wrong
        </p>
        <h1 className="text-3xl sm:text-4xl font-bold tracking-[-0.03em]">Unexpected error</h1>
        <p className="text-sm text-[#475569] leading-relaxed">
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
            className="px-6 py-3 rounded-full border border-slate-900/[0.1] text-[#0F172A] hover:border-[#60A5FA]/50 text-sm font-medium transition-colors"
          >
            Back Home
          </Link>
        </div>
      </div>
    </div>
  );
}
