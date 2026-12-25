'use client';

import React from 'react';
import Link from 'next/link';
import { LayoutDashboard, LogIn, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/components/features/auth/AuthContext';

export default function NavAuthButton({ onClick }: { onClick?: () => void }) {
  const { profile, loading } = useAuth();

  if (loading) {
    return (
      <span className="w-20 h-9 rounded-full bg-white/[0.05] inline-block" aria-hidden="true" />
    );
  }

  if (profile) {
    return (
      <div className="flex items-center gap-1.5">
        {profile.role === 'admin' && (
          <Link
            href="/admin"
            onClick={onClick}
            className="px-3 py-2 rounded-full border border-emerald-500/35 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 text-[12px] font-semibold inline-flex items-center gap-1 transition-colors"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Admin</span>
          </Link>
        )}
        <Link
          href="/dashboard"
          onClick={onClick}
          className="px-3.5 py-2 rounded-full border border-[#60A5FA]/35 bg-[#3B82F6]/10 hover:bg-[#3B82F6]/20 text-[#93C5FD] text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors"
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
      className="px-3.5 py-2 rounded-full border border-white/[0.12] hover:border-[#60A5FA]/50 text-[#CBD5E1] hover:text-white text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors"
    >
      <LogIn className="w-3.5 h-3.5" />
      <span>Sign In</span>
    </Link>
  );
}
