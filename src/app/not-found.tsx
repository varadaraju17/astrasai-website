import Link from 'next/link';
import { ArrowRight } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="min-h-screen bg-white text-[#0F172A] flex items-center justify-center px-5">
      <div className="max-w-lg text-center space-y-6 p-10 rounded-[28px] border border-slate-900/[0.08] bg-[#F3F5FA]">
        <p className="text-xs font-mono uppercase tracking-[0.2em] text-[#2563EB]">Error 404</p>
        <h1 className="text-4xl sm:text-5xl font-bold tracking-[-0.03em]">Page not found</h1>
        <p className="text-sm text-[#475569] leading-relaxed">
          The page you&apos;re looking for doesn&apos;t exist or may have moved.
        </p>
        <div className="pt-2 flex flex-wrap justify-center gap-3">
          <Link
            href="/"
            className="aurora-btn px-6 py-3 rounded-full text-sm font-semibold inline-flex items-center gap-2"
          >
            Back Home <ArrowRight className="w-4 h-4" />
          </Link>
          <Link
            href="/services"
            className="px-6 py-3 rounded-full border border-slate-900/[0.1] text-[#0F172A] hover:border-[#60A5FA]/50 text-sm font-medium transition-colors"
          >
            View Services
          </Link>
        </div>
      </div>
    </div>
  );
}
