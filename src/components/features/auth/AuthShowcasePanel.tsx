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
    <div className="lg:col-span-5 rounded-[26px] petrol-panel p-8 sm:p-9 text-white flex flex-col justify-between gap-8 relative overflow-hidden">
      <div className="relative space-y-5">
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-[#18C4D8]/35 bg-[#18C4D8]/15 text-[11px] font-mono font-semibold uppercase tracking-[0.14em] text-[#6DE4F2]">
          <Sparkles className="w-3 h-3" />
          Astras AI Lab
        </span>
        <h2 className="text-2xl sm:text-3xl font-bold tracking-[-0.025em] text-white leading-tight">
          Your workspace for{' '}
          <span className="font-editorial italic font-normal text-[#6DE4F2]">AI websites</span>,
          saved drafts &amp; smart tools
        </h2>
        <p className="text-sm text-[#BDD6DF] leading-relaxed">
          Create one free account to generate responsive designs, save versions to your cloud
          library, and unlock all 11 AI studios.
        </p>

        <div className="space-y-3 pt-2">
          {PERKS.map((item) => (
            <div
              key={item.title}
              className="flex items-start gap-3 p-3.5 rounded-2xl border border-white/15 bg-white/[0.07]"
            >
              <CheckCircle2 className="w-4 h-4 text-[#6DE4F2] shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-semibold text-white">{item.title}</p>
                <p className="text-[11px] text-[#BDD6DF] mt-0.5">{item.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="relative flex flex-wrap gap-2 pt-3 border-t border-white/15 text-[11px] text-[#D5E9EF]">
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/[0.08] border border-white/10">
          <ShieldCheck className="w-3.5 h-3.5 text-[#2BB673]" />
          HttpOnly Session Cookies
        </span>
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/[0.08] border border-white/10">
          <Zap className="w-3.5 h-3.5 text-[#E3A148]" />
          Zero Credit Card Needed
        </span>
      </div>
    </div>
  );
}
