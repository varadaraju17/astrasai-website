'use client';

import React from 'react';
import Link from 'next/link';
import { LayoutDashboard, LogIn, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/components/features/auth/AuthContext';

export default function NavAuthButton({ onClick }: { onClick?: () => void }) {
  const { profile, loading } = useAuth();

  if (loading) {
    return (
      <span
        className="w-20 h-9 rounded-xl bg-slate-100/80 dark:bg-[#0F2D3A] inline-block"
        aria-hidden="true"
      />
    );
  }

  if (profile) {
    const firstName = profile.displayName.split(' ')[0];
    return (
      <div className="flex items-center gap-1.5">
        {profile.role === 'admin' && (
          <Link
            href="/admin"
            onClick={onClick}
            className="px-2.5 py-2 rounded-xl border border-emerald-200/90 bg-emerald-50/90 hover:bg-emerald-100/90 text-emerald-700 dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:hover:bg-emerald-500/25 dark:text-emerald-200 text-[12px] font-semibold inline-flex items-center gap-1 transition-colors whitespace-nowrap"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Admin</span>
          </Link>
        )}
        <Link
          href="/dashboard"
          onClick={onClick}
          className="pl-1.5 pr-3 py-1.5 rounded-xl border border-sky-200/90 bg-sky-50/90 hover:bg-sky-100/80 hover:border-sky-300 text-slate-800 dark:border-[#22D3EE]/30 dark:bg-[#0F2D3A] dark:hover:bg-[#153949] dark:text-[#ECF6F9] text-[13px] font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
        >
          <span className="w-6 h-6 rounded-lg bg-white border border-sky-200/80 text-sky-700 dark:bg-[#143947] dark:border-[#22D3EE]/25 dark:text-[#67E8F9] flex items-center justify-center shrink-0">
            <LayoutDashboard className="w-3.5 h-3.5" />
          </span>
          <span className="max-w-[92px] truncate">{firstName}</span>
        </Link>
      </div>
    );
  }

  return (
    <Link
      href="/login"
      onClick={onClick}
      className="px-3.5 py-2 rounded-xl border border-slate-200/90 bg-white/90 hover:border-sky-300 text-slate-700 hover:text-slate-900 dark:border-white/15 dark:bg-[#0C2530] dark:hover:bg-[#143947] dark:text-[#ECF6F9] text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors shadow-sm whitespace-nowrap"
    >
      <LogIn className="w-3.5 h-3.5 text-sky-600 dark:text-[#22D3EE]" />
      <span>Sign In</span>
    </Link>
  );
}
