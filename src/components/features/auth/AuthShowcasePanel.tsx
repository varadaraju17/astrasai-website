'use client';

import React from 'react';
import { CheckCircle2, ShieldCheck, Sparkles, Zap } from 'lucide-react';

const PERKS = [
  { title: '3 AI Website Previews / day', desc: 'Desktop & mobile live sandbox + HTML export' },
  { title: '3 Saved Cloud Projects', desc: 'Filter, preview, download, and manage anytime' },
  {
    title: '30 Astra AI Messages / day',
    desc: 'Higher limits than guest chat with full tech scope',
  },
];

export default function AuthShowcasePanel() {
  return (
    <div className="lg:col-span-5 rounded-[28px] border border-slate-900/[0.08] bg-gradient-to-br from-[#F3F5FA] via-[#F3F5FA] to-[#F3F5FA] p-8 sm:p-9 flex flex-col justify-between gap-8 relative overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -right-24 w-64 h-64 rounded-full bg-[#3B82F6]/20 blur-3xl"
      />
      <div className="relative space-y-5">
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-[#60A5FA]/30 bg-[#3B82F6]/10 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#4F46E5]">
          <Sparkles className="w-3 h-3" />
          Astras AI Lab
        </span>
        <h2 className="text-2xl sm:text-3xl font-bold tracking-[-0.02em] text-[#0F172A] leading-tight">
          Your workspace for AI websites, saved drafts &amp; smart tools
        </h2>
        <p className="text-sm text-[#475569] leading-relaxed">
          Create one free account to generate responsive designs, save versions to your cloud
          library, and unlock upcoming AI &amp; ML utilities.
        </p>

        <div className="space-y-3 pt-2">
          {PERKS.map((item) => (
            <div
              key={item.title}
              className="flex items-start gap-3 p-3.5 rounded-2xl border border-slate-900/[0.08] bg-slate-900/[0.03]"
            >
              <CheckCircle2 className="w-4 h-4 text-[#2563EB] shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-semibold text-[#0F172A]">{item.title}</p>
                <p className="text-[11px] text-[#475569] mt-0.5">{item.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="relative flex flex-wrap gap-2 pt-2 border-t border-slate-900/[0.08] text-[11px] text-[#475569]">
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-900/[0.03]">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
          HttpOnly Session Cookies
        </span>
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-900/[0.03]">
          <Zap className="w-3.5 h-3.5 text-[#2563EB]" />
          Zero Credit Card Needed
        </span>
      </div>
    </div>
  );
}
