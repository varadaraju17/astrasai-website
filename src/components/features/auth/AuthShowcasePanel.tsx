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
    <div className="lg:col-span-5 rounded-[28px] border border-white/[0.08] bg-gradient-to-br from-[#0B101C] via-[#0B1224] to-[#081020] p-8 sm:p-9 flex flex-col justify-between gap-8 relative overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -right-24 w-64 h-64 rounded-full bg-[#3B82F6]/20 blur-3xl"
      />
      <div className="relative space-y-5">
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-[#60A5FA]/30 bg-[#3B82F6]/10 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#93C5FD]">
          <Sparkles className="w-3 h-3" />
          Astras AI Lab
        </span>
        <h2 className="text-2xl sm:text-3xl font-bold tracking-[-0.02em] text-[#F5F7FB] leading-tight">
          Your workspace for AI websites, saved drafts &amp; smart tools
        </h2>
        <p className="text-sm text-[#94A3B8] leading-relaxed">
          Create one free account to generate responsive designs, save versions to your cloud
          library, and unlock upcoming AI &amp; ML utilities.
        </p>

        <div className="space-y-3 pt-2">
          {PERKS.map((item) => (
            <div
              key={item.title}
              className="flex items-start gap-3 p-3.5 rounded-2xl border border-white/[0.06] bg-white/[0.02]"
            >
              <CheckCircle2 className="w-4 h-4 text-[#60A5FA] shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-semibold text-[#F5F7FB]">{item.title}</p>
                <p className="text-[11px] text-[#94A3B8] mt-0.5">{item.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="relative flex flex-wrap gap-2 pt-2 border-t border-white/[0.08] text-[11px] text-[#94A3B8]">
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/[0.04]">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
          HttpOnly Session Cookies
        </span>
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/[0.04]">
          <Zap className="w-3.5 h-3.5 text-[#60A5FA]" />
          Zero Credit Card Needed
        </span>
      </div>
    </div>
  );
}
