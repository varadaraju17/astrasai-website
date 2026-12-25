'use client';

import React from 'react';
import Link from 'next/link';
import { LayoutDashboard, LogIn, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/components/features/auth/AuthContext';

export default function NavAuthButton({ onClick }: { onClick?: () => void }) {
  const { profile, loading } = useAuth();

  if (loading) {
    return (
      <span className="w-20 h-9 rounded-full bg-slate-900/[0.03] inline-block whitespace-nowrap" aria-hidden="true" />
    );
  }

  if (profile) {
    return (
      <div className="flex items-center gap-1.5">
        {profile.role === 'admin' && (
          <Link
            href="/admin"
            onClick={onClick}
            className="px-3 py-2 rounded-full border border-emerald-500/35 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 text-[12px] font-semibold inline-flex items-center gap-1 transition-colors whitespace-nowrap"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Admin</span>
          </Link>
        )}
        <Link
          href="/dashboard"
          onClick={onClick}
          className="px-3.5 py-2 rounded-full border border-[#60A5FA]/35 bg-[#3B82F6]/10 hover:bg-[#3B82F6]/20 text-[#4F46E5] text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
        >
          <LayoutDashboard className="w-3.5 h-3.5" />
          <span className="max-w-[90px] truncate">{profile.displayName.split(' ')[0]}</span>
        </Link>
      </div>
    );
  }

  return (
    <Link
      href="/login"
      onClick={onClick}
      className="px-3.5 py-2 rounded-full border border-slate-900/[0.1] hover:border-[#60A5FA]/50 text-[#334155] hover:text-[#0F172A] text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
    >
      <LogIn className="w-3.5 h-3.5" />
      <span>Sign In</span>
    </Link>
  );
}
