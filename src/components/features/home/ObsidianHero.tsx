'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  MessageCircle,
  Presentation,
  Sparkles,
} from 'lucide-react';
import { BRAND } from '@/data/siteData';
import { EnterpriseEyebrow, StudioMark, WindowChrome } from '@/components/ui/EnterpriseUI';

type PreviewTab = 'agent' | 'docs' | 'seo' | 'builder';

const FACTS = [
  { k: '2–6 wks', v: 'Concept to production' },
  { k: '₹15,000', v: 'Websites starting from' },
  { k: '11', v: 'Live AI studios to try' },
  { k: '30 days', v: 'Post-launch support included' },
];

const SUITE_DOCK: Array<{
  label: string;
  href: string;
  kind: 'agent' | 'builder' | 'docs' | 'seo' | 'voice';
}> = [
  { label: 'Agent Hub', href: '/agent', kind: 'agent' },
  { label: 'Builder', href: '/demo-preview', kind: 'builder' },
  { label: 'Documents', href: '/tools/doc-studio', kind: 'docs' },
  { label: 'SEO Audit', href: '/tools/seo-snapshot', kind: 'seo' },
  { label: 'Voice', href: '/tools/voice-studio', kind: 'voice' },
];

const PREVIEW_TABS: Array<{ id: PreviewTab; label: string; kind: 'agent' | 'docs' | 'seo' | 'builder' }> = [
  { id: 'agent', label: 'Agent', kind: 'agent' },
  { id: 'docs', label: 'Docs', kind: 'docs' },
  { id: 'seo', label: 'SEO', kind: 'seo' },
  { id: 'builder', label: 'Builder', kind: 'builder' },
];

const TAB_HREF: Record<PreviewTab, string> = {
  agent: '/agent',
  docs: '/tools/doc-studio',
  seo: '/tools/seo-snapshot',
  builder: '/demo-preview',
};

function HeroProductPreview({ tab }: { tab: PreviewTab }) {
  if (tab === 'agent') {
    return (
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-2.5 p-3 rounded-xl ent-well">
          <StudioMark kind="agent" className="w-5 h-5 shrink-0" />
          <span className="text-xs text-[#334155] truncate">
            Audit astrasai.in and summarize key SEO fixes
          </span>
        </div>
        <div className="flex flex-col gap-3 p-4 rounded-xl border border-slate-900/[0.08] bg-white">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-mono text-[#0E7490]">seo_snapshot · completed</span>
            <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-600/20 text-[10px] font-mono font-semibold uppercase tracking-wider text-emerald-700">
              Verified
            </span>
          </div>
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl border border-emerald-600/20 bg-emerald-50 flex items-center justify-center shrink-0">
              <span className="text-lg font-bold font-mono tabular-nums-strict text-emerald-700">86</span>
            </div>
            <div className="flex flex-col gap-1 min-w-0">
              <p className="text-xs font-semibold text-[#0F172A]">Grade B · Technical audit</p>
              <p className="text-[11px] text-[#475569]">8 checks passed · 2 metadata suggestions</p>
            </div>
          </div>
          <div className="flex flex-col gap-1.5 pt-2 border-t border-slate-900/[0.08]">
            {[
              'Schema JSON-LD & canonical verified',
              'Images include descriptive alt text',
              'Shorten title tag for sharper SERP fit',
            ].map((row) => (
              <div key={row} className="flex items-center gap-2 text-[11px] text-[#334155]">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span className="truncate">{row}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (tab === 'docs') {
    return (
      <div className="flex flex-col gap-3">
        <div className="grid grid-cols-12 gap-2.5">
          <div className="col-span-5 flex flex-col gap-2 p-3 rounded-xl ent-well">
            <div className="h-14 rounded-lg bg-white border border-slate-900/[0.08] flex items-center justify-center">
              <FileText className="w-6 h-6 text-[#4F46E5]" />
            </div>
            <div className="h-1.5 w-4/5 rounded bg-slate-900/10" />
            <div className="h-1.5 w-3/5 rounded bg-slate-900/[0.06]" />
          </div>
          <div className="col-span-7 flex flex-col gap-2 p-3 rounded-xl border border-slate-900/[0.08] bg-white">
            <p className="mono-label text-[10px] text-[#475569]">Structured output</p>
            <div className="flex flex-col gap-1.5">
              <div className="flex justify-between text-[10px] text-[#475569] border-b border-slate-900/[0.08] pb-1">
                <span>Item</span>
                <span>Amount</span>
              </div>
              {[
                ['Cloud Compute', '₹12,400'],
                ['API Gateway', '₹4,200'],
                ['Analytics Suite', '₹2,800'],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between text-[11px] text-[#334155]">
                  <span>{k}</span>
                  <span className="font-mono tabular-nums-strict text-[#0F172A]">{v}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {[
            { label: 'PDF', icon: FileText, color: 'text-rose-600' },
            { label: 'Excel', icon: FileSpreadsheet, color: 'text-emerald-600' },
            { label: 'Slides', icon: Presentation, color: 'text-amber-600' },
          ].map((fmt) => {
            const Icon = fmt.icon;
            return (
              <div
                key={fmt.label}
                className="px-3 py-2 rounded-lg border border-slate-900/[0.08] bg-white flex items-center justify-center gap-1.5 text-[11px] font-semibold text-[#334155]"
              >
                <Icon className={`w-3.5 h-3.5 ${fmt.color}`} />
                {fmt.label}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (tab === 'seo') {
    return (
      <div className="flex flex-col gap-3">
        <div className="p-3.5 rounded-xl border border-slate-900/[0.08] bg-white flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-[#0F172A]">Health overview</p>
            <p className="text-[11px] text-[#475569]">Desktop &amp; mobile crawl checks</p>
          </div>
          <span className="text-2xl font-bold font-mono text-[#0F172A] tabular-nums-strict">
            92<span className="text-xs text-[#475569]">/100</span>
          </span>
        </div>
        <div className="flex flex-col gap-2.5">
          {[
            { label: 'Core Metadata', pct: 95 },
            { label: 'Structured Schema', pct: 100 },
            { label: 'AI Brand Visibility', pct: 74 },
          ].map((bar) => (
            <div key={bar.label} className="flex flex-col gap-1">
              <div className="flex justify-between text-[11px]">
                <span className="text-[#334155]">{bar.label}</span>
                <span className="font-mono text-[#475569] tabular-nums-strict">{bar.pct}%</span>
              </div>
              <div className="h-1.5 rounded-full bg-slate-900/[0.06] overflow-hidden">
                <div className="h-full rounded-full aurora-top-line" style={{ width: `${bar.pct}%` }} />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="relative rounded-xl overflow-hidden border border-slate-900/[0.08] h-[196px]">
      <Image
        src={BRAND.heroImage}
        alt="Astras AI architecture preview"
        fill
        priority
        sizes="(max-width: 1024px) 100vw, 40vw"
        className="object-cover"
      />
      <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2 p-2.5 rounded-lg bg-white/95 backdrop-blur-md border border-slate-900/[0.08] shadow-sm">
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="w-3.5 h-3.5 text-[#4F46E5] shrink-0" />
          <span className="text-[11px] font-semibold text-[#0F172A] truncate">
            Responsive HTML5 concept ready
          </span>
        </div>
        <span className="text-[10px] font-mono uppercase tracking-wider text-emerald-700 shrink-0">
          Exportable
        </span>
      </div>
    </div>
  );
}

export default function ObsidianHero() {
  const [activeTab, setActiveTab] = useState<PreviewTab>('agent');

  return (
    <section id="home" className="relative z-10 max-w-7xl mx-auto px-5 md:px-8 pt-28 md:pt-36 pb-20">
      <div className="grid lg:grid-cols-12 gap-12 lg:gap-10 items-center">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
          className="lg:col-span-6 flex flex-col gap-7"
        >
          <div>
            <EnterpriseEyebrow label={BRAND.badge} tone="cyan" />
          </div>

          <h1 className="font-bold text-[2.6rem] sm:text-5xl xl:text-[4.25rem] leading-[1.02] tracking-[-0.045em] text-[#0F172A] text-balance">
            AI systems, <span className="aurora-text">engineered</span> to multiply your growth.
          </h1>

          <p className="text-base sm:text-[17px] text-[#334155] max-w-xl leading-relaxed text-pretty">
            High-converting AI websites, cross-platform mobile apps, and autonomous AI agents — built in
            Bangalore with production-grade security and shipped in weeks, not months.
          </p>

          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/contact"
              className="aurora-btn group px-6 py-3.5 rounded-full text-sm font-semibold inline-flex items-center gap-2"
            >
              Start your project
              <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
            </Link>
            <Link
              href="/agent"
              className="ent-btn-secondary px-6 py-3.5 rounded-full text-sm font-semibold inline-flex items-center gap-2"
            >
              <StudioMark kind="agent" className="w-4 h-4" />
              Launch AI Agent
            </Link>
            <a
              href={BRAND.whatsapp}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-3 text-sm font-medium text-[#334155] hover:text-[#0F172A] inline-flex items-center gap-1.5 transition-colors"
            >
              <MessageCircle className="w-4 h-4 text-emerald-600" />
              WhatsApp
            </a>
          </div>

          <div className="flex flex-col gap-2.5 pt-2">
            <p className="mono-label text-[#475569]">Explore the live suite</p>
            <div className="flex flex-wrap gap-2">
              {SUITE_DOCK.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="group inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-slate-900/[0.1] bg-white hover:border-[#4F46E5]/30 hover:bg-[#F8FAFC] text-xs font-medium text-[#334155] transition-colors"
                >
                  <StudioMark kind={item.kind} className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                  <ArrowUpRight className="w-3 h-3 text-[#475569] group-hover:text-[#4F46E5] transition-colors" />
                </Link>
              ))}
            </div>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
          className="lg:col-span-6"
        >
          <div className="aurora-card-frame rounded-[24px] p-px shadow-[0_1px_2px_rgba(15,23,42,0.05),0_40px_80px_-32px_rgba(79,70,229,0.35)]">
            <WindowChrome
              title="Astras Workspace"
              subtitle="astrasai.in/agent"
              badge="Live"
              className="rounded-[23px] border-0 shadow-none"
            >
              <div className="flex flex-col gap-5 p-5 sm:p-6 bg-white">
                <div role="tablist" aria-label="Workspace preview" className="grid grid-cols-4 gap-1 p-1 rounded-xl ent-well">
                  {PREVIEW_TABS.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      role="tab"
                      aria-selected={activeTab === t.id}
                      onClick={() => setActiveTab(t.id)}
                      className={`px-2.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all ${
                        activeTab === t.id
                          ? 'bg-white text-[#0F172A] border border-slate-900/[0.08] shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                          : 'border border-transparent text-[#475569] hover:text-[#0F172A]'
                      }`}
                    >
                      <StudioMark kind={t.kind} className="w-4 h-4 shrink-0 hidden sm:block" />
                      <span>{t.label}</span>
                    </button>
                  ))}
                </div>

                <div className="min-h-[212px]">
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={activeTab}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.2 }}
                    >
                      <HeroProductPreview tab={activeTab} />
                    </motion.div>
                  </AnimatePresence>
                </div>

                <div className="pt-3 border-t border-slate-900/[0.08] flex items-center justify-between gap-3">
                  <span className="mono-label text-[10px] text-[#475569]">Role-protected workspace</span>
                  <Link
                    href={TAB_HREF[activeTab]}
                    className="text-xs font-semibold text-[#2563EB] hover:text-[#4F46E5] inline-flex items-center gap-1 transition-colors"
                  >
                    Open workspace <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            </WindowChrome>
          </div>
        </motion.div>
      </div>

      <dl className="mt-20 grid grid-cols-2 md:grid-cols-4 border-y border-slate-900/[0.08]">
        {FACTS.map((item, i) => (
          <div
            key={item.v}
            className={`flex flex-col gap-1.5 px-5 py-6 ${i % 2 === 1 ? 'border-l' : ''} ${i > 1 ? 'border-t md:border-t-0' : ''} ${i === 2 ? 'md:border-l' : ''} border-slate-900/[0.08]`}
          >
            <dt className="mono-label text-[#475569] order-2">{item.v}</dt>
            <dd className="text-2xl sm:text-3xl font-semibold font-mono tabular-nums-strict tracking-tight text-[#0F172A] order-1">
              {item.k}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
