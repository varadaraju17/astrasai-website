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
              accent: 'bg-gradient-to-r from-cyan-400 via-blue-500 to-violet-500',
            },
            {
              label: 'Astra AI Messages Today',
              used: quotas.askUsed,
              limit: quotas.askLimit,
              accent: 'bg-cyan-400',
            },
            {
              label: 'Cloud Saved Previews',
              used: quotas.savedPreviewsCount,
              limit: quotas.savedPreviewsLimit,
              accent: 'bg-emerald-400',
            },
          ].map((stat) => {
            const pct = Math.min(100, Math.round((stat.used / Math.max(1, stat.limit)) * 100));
            const remaining = Math.max(0, stat.limit - stat.used);
            return (
              <div
                key={stat.label}
                className="ent-panel-interactive rounded-2xl p-5 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs text-[#94A3B8] font-medium">{stat.label}</p>
                  <span className="text-[11px] font-mono text-[#CBD5E1]">{remaining} left</span>
                </div>
                <p className="text-3xl font-bold text-[#F5F7FB]">
                  {stat.used}{' '}
                  <span className="text-sm font-normal text-[#94A3B8]">/ {stat.limit}</span>
                </p>
                <div className="h-2 rounded-full bg-white/[0.06] overflow-hidden">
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

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Link
          href="/demo-preview"
          className="group ent-panel-interactive rounded-[24px] p-6 space-y-2"
        >
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#60A5FA]">
            Live Tool
          </p>
          <h3 className="text-lg font-bold text-[#F5F7FB] flex items-center justify-between">
            AI Website Design Preview
            <ArrowRight className="w-4 h-4 text-[#60A5FA] group-hover:translate-x-1 transition-transform" />
          </h3>
          <p className="text-xs text-[#94A3B8] leading-relaxed">
            Generate a fresh responsive landing page concept and save versions straight to your
            library.
          </p>
        </Link>
        <Link
          href="/tools"
          className="group ent-panel-interactive rounded-[24px] p-6 space-y-2"
        >
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-emerald-400">
            AI Suite
          </p>
          <h3 className="text-lg font-bold text-[#F5F7FB] flex items-center justify-between">
            Explore Astras AI Lab
            <ArrowRight className="w-4 h-4 text-[#60A5FA] group-hover:translate-x-1 transition-transform" />
          </h3>
          <p className="text-xs text-[#94A3B8] leading-relaxed">
            Launch Document Studio, SEO &amp; Brand Snapshot, Voice Studio, Invoice Auditor, and
            the unified Agent Hub.
          </p>
        </Link>
      </div>
    </div>
  );
}
