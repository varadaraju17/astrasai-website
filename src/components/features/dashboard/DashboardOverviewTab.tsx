'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import type { UserQuotaStatus } from '@/types';

export default function DashboardOverviewTab({ quotas }: { quotas: UserQuotaStatus | null }) {
  return (
    <div className="space-y-6">
      {quotas && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            {
              label: 'AI Website Previews Today',
              used: quotas.previewsUsed,
              limit: quotas.previewsLimit,
              accent: 'bg-sky-600',
              card: 'porcelain-sky',
              chip: 'text-sky-700 bg-sky-100/90 border-sky-200/80',
            },
            {
              label: 'Astra AI Messages Today',
              used: quotas.askUsed,
              limit: quotas.askLimit,
              accent: 'bg-emerald-600',
              card: 'porcelain-mint',
              chip: 'text-emerald-700 bg-emerald-100/90 border-emerald-200/80',
            },
            {
              label: 'Cloud Saved Previews',
              used: quotas.savedPreviewsCount,
              limit: quotas.savedPreviewsLimit,
              accent: 'bg-amber-500',
              card: 'porcelain-amber',
              chip: 'text-amber-800 bg-amber-100/90 border-amber-200/80',
            },
          ].map((stat) => {
            const pct = Math.min(100, Math.round((stat.used / Math.max(1, stat.limit)) * 100));
            const remaining = Math.max(0, stat.limit - stat.used);
            return (
              <div key={stat.label} className={`rounded-2xl p-5 space-y-3 ${stat.card}`}>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs text-slate-600 font-medium">{stat.label}</p>
                  <span
                    className={`px-2 py-0.5 rounded-full border text-[11px] font-mono font-semibold ${stat.chip}`}
                  >
                    {remaining} left
                  </span>
                </div>
                <p className="text-3xl font-semibold tracking-tight text-slate-900">
                  {stat.used}{' '}
                  <span className="text-sm font-normal text-slate-500">/ {stat.limit}</span>
                </p>
                <div className="h-1.5 rounded-full bg-slate-200/80 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${stat.accent} transition-all`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Link
          href="/workspace"
          className="group rounded-2xl border border-[#0C7C92]/30 bg-gradient-to-br from-[#07212B] to-[#0B3544] p-5 space-y-2 text-white shadow-sm transition-transform hover:-translate-y-0.5"
        >
          <p className="text-[11px] font-mono font-semibold uppercase tracking-[0.12em] text-[#67E8F9]">
            AI Ecosystem
          </p>
          <h3 className="text-base font-semibold text-white flex items-center justify-between">
            Open Workspace OS
            <ArrowRight className="w-4 h-4 text-[#22D3EE] group-hover:translate-x-1 transition-all" />
          </h3>
          <p className="text-xs text-[#CBE2E9] leading-relaxed">
            Launch your full-screen OS: Chat, Projects, Agents, Workflows, Shield, Evals &amp; Team
            controls.
          </p>
        </Link>
        <Link
          href="/demo-preview"
          className="group rounded-2xl porcelain-sky p-5 space-y-2 hover:-translate-y-0.5"
        >
          <p className="text-[11px] font-mono font-semibold uppercase tracking-[0.12em] text-sky-700">
            Live Tool
          </p>
          <h3 className="text-base font-semibold text-slate-900 flex items-center justify-between">
            AI Website Design Preview
            <ArrowRight className="w-4 h-4 text-sky-600 group-hover:translate-x-1 transition-all" />
          </h3>
          <p className="text-xs text-slate-600 leading-relaxed">
            Generate a fresh responsive landing page concept and save versions straight to your
            library.
          </p>
        </Link>
        <Link
          href="/tools"
          className="group rounded-2xl porcelain-mint p-5 space-y-2 hover:-translate-y-0.5"
        >
          <p className="text-[11px] font-mono font-semibold uppercase tracking-[0.12em] text-emerald-700">
            AI Suite
          </p>
          <h3 className="text-base font-semibold text-slate-900 flex items-center justify-between">
            Explore Astras AI Lab
            <ArrowRight className="w-4 h-4 text-emerald-600 group-hover:translate-x-1 transition-all" />
          </h3>
          <p className="text-xs text-slate-600 leading-relaxed">
            Launch Document Studio, SEO &amp; Brand Snapshot, Voice Studio, Invoice Auditor, and the
            unified Agent Hub.
          </p>
        </Link>
      </div>
    </div>
  );
}
