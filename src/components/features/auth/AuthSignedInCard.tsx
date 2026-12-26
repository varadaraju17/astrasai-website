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
    <div className="max-w-lg mx-auto rounded-3xl porcelain-sky p-10 text-center space-y-6 shadow-[0_22px_54px_-22px_rgba(15,23,42,0.14)]">
      <div className="w-14 h-14 rounded-2xl bg-sky-100/90 border border-sky-200/80 mx-auto flex items-center justify-center">
        <Sparkles className="w-7 h-7 text-sky-700" />
      </div>
      <div className="space-y-1.5">
        <h1 className="text-2xl font-bold text-slate-900">Welcome back, {displayName}</h1>
        <p className="text-sm text-slate-600">{email}</p>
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
          className="px-5 py-2.5 rounded-xl border border-slate-200/90 bg-white/90 hover:border-sky-300 text-slate-800 text-sm font-medium shadow-sm"
        >
          Live Demo
        </Link>
        {isAdmin && (
          <Link
            href="/admin"
            className="px-5 py-2.5 rounded-xl border border-emerald-200/80 bg-emerald-50 text-emerald-700 text-sm font-semibold"
          >
            Admin Console
          </Link>
        )}
      </div>
    </div>
  );
}
