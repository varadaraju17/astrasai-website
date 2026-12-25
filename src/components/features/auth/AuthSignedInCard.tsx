'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowRight, Sparkles } from 'lucide-react';

interface AuthSignedInCardProps {
  displayName: string;
  email: string;
  isAdmin: boolean;
}

export default function AuthSignedInCard({ displayName, email, isAdmin }: AuthSignedInCardProps) {
  return (
    <div className="max-w-lg mx-auto rounded-[28px] border border-slate-900/[0.1] bg-[#F3F5FA] p-10 text-center space-y-6 shadow-[0_30px_90px_rgba(15,23,42,0.08)]">
      <div className="w-14 h-14 rounded-2xl bg-[#3B82F6]/15 border border-[#60A5FA]/30 mx-auto flex items-center justify-center">
        <Sparkles className="w-7 h-7 text-[#2563EB]" />
      </div>
      <div className="space-y-1.5">
        <h1 className="text-2xl font-bold text-[#0F172A]">Welcome back, {displayName}</h1>
        <p className="text-sm text-[#475569]">{email}</p>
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
          className="px-5 py-2.5 rounded-xl border border-slate-900/[0.1] hover:border-[#60A5FA]/50 text-[#0F172A] text-sm font-medium"
        >
          Live Demo
        </Link>
        {isAdmin && (
          <Link
            href="/admin"
            className="px-5 py-2.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 text-emerald-700 text-sm font-semibold"
          >
            Admin Console
          </Link>
        )}
      </div>
    </div>
  );
}
