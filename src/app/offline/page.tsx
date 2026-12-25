import type { Metadata } from 'next';
import Link from 'next/link';
import { WifiOff } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Offline',
  description: 'You are currently offline. Reconnect to continue using Astras AI.',
  robots: { index: false, follow: false },
};

export default function OfflinePage() {
  return (
    <div className="min-h-[75vh] flex items-center justify-center px-5 pt-24 pb-16">
      <div className="max-w-md w-full rounded-[26px] border border-slate-900/[0.1] bg-[#F3F5FA]/95 p-8 text-center space-y-5 shadow-[0_24px_70px_rgba(15,23,42,0.08)]">
        <div className="mx-auto w-14 h-14 rounded-2xl border border-cyan-400/30 bg-cyan-500/10 flex items-center justify-center">
          <WifiOff className="w-7 h-7 text-cyan-700" />
        </div>
        <div className="space-y-2">
          <h1 className="text-2xl font-bold text-[#0F172A]">You&apos;re offline</h1>
          <p className="text-sm text-[#475569] leading-relaxed">
            Astras AI needs an internet connection to run AI tools and load live pages. Reconnect
            and try again.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
          <Link
            href="/"
            className="aurora-btn px-5 py-2.5 rounded-xl text-sm font-semibold inline-flex items-center justify-center"
          >
            Back to Home
          </Link>
        </div>
      </div>
    </div>
  );
}
