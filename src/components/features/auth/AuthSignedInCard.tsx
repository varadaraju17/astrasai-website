'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowRight, Sparkles } from 'lucide-react';

interface AuthSignedInCardProps {
  displayName: string;
  email: string;
  isAdmin: boolean;
}

export default function AuthSignedInCard({
  displayName,
  email,
  isAdmin,
}: AuthSignedInCardProps) {
  return (
    <div className="max-w-lg mx-auto rounded-[28px] border border-white/[0.1] bg-[#0B101C] p-10 text-center space-y-6 shadow-[0_30px_90px_rgba(0,0,0,0.65)]">
      <div className="w-14 h-14 rounded-2xl bg-[#3B82F6]/15 border border-[#60A5FA]/30 mx-auto flex items-center justify-center">
        <Sparkles className="w-7 h-7 text-[#60A5FA]" />
      </div>
      <div className="space-y-1.5">
        <h1 className="text-2xl font-bold text-[#F5F7FB]">Welcome back, {displayName}</h1>
        <p className="text-sm text-[#94A3B8]">{email}</p>
      </div>
      <div className="flex flex-wrap gap-3 justify-center pt-1">
        <Link
          href="/dashboard"
          className="aurora-btn px-5 py-2.5 rounded-xl text-sm font-semibold inline-flex items-center gap-1.5"
        >
          Open Dashboard
          <ArrowRight className="w-4 h-4" />
        </Link>
        <Link
          href="/demo-preview"
          className="px-5 py-2.5 rounded-xl border border-white/[0.12] hover:border-[#60A5FA]/50 text-[#F5F7FB] text-sm font-medium"
        >
          Live Demo
        </Link>
        {isAdmin && (
          <Link
            href="/admin"
            className="px-5 py-2.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 text-emerald-300 text-sm font-semibold"
          >
            Admin Console
          </Link>
        )}
      </div>
    </div>
  );
}
