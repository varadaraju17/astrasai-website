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

const METRICS = [
  { k: '99.99%', v: 'Reliability Architecture', cls: 'from-cyan-200 to-blue-400' },
  { k: '2–6 Wks', v: 'Concept to Production', cls: 'from-blue-200 to-indigo-400' },
  { k: '256-bit', v: 'Encrypted Infrastructure', cls: 'from-indigo-200 to-violet-400' },
  { k: '6+', v: 'Integrated AI Workspaces', cls: 'from-violet-200 to-pink-300' },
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

function HeroProductPreview({ tab }: { tab: PreviewTab }) {
  if (tab === 'agent') {
    return (
      <div className="space-y-3">
        <div className="flex items-center gap-2.5 p-3 rounded-xl ent-well">
          <StudioMark kind="agent" className="w-5 h-5 shrink-0" />
          <span className="text-xs text-[#E2E8F0] truncate">
            Audit astrasai.in and summarize key SEO fixes
          </span>
        </div>
        <div className="p-4 rounded-xl border border-white/[0.08] bg-[#0B1120] space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-mono text-cyan-300">seo_snapshot · completed</span>
            <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-[10px] font-semibold text-emerald-200">
              Verified
            </span>
          </div>
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl border border-emerald-400/35 bg-emerald-500/10 flex items-center justify-center shrink-0">
              <span className="text-lg font-bold font-mono text-emerald-300">86</span>
            </div>
            <div className="space-y-1 min-w-0">
              <p className="text-xs font-semibold text-[#F8FAFC]">Grade B · Technical Audit</p>
              <p className="text-[11px] text-[#94A3B8]">8 checks passed · 2 metadata suggestions</p>
            </div>
          </div>
          <div className="space-y-1.5 pt-2 border-t border-white/[0.07]">
            {['Schema JSON-LD & canonical verified', 'All 24 images include descriptive alt text', 'Shorten title tag for sharper SERP fit'].map((row) => (
              <div key={row} className="flex items-center gap-2 text-[11px] text-[#CBD5E1]">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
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
      <div className="space-y-3">
        <div className="grid grid-cols-12 gap-2.5">
          <div className="col-span-5 p-3 rounded-xl ent-well space-y-2">
            <div className="h-14 rounded-lg bg-gradient-to-br from-indigo-500/20 via-fuchsia-500/15 to-cyan-500/10 border border-white/[0.08] flex items-center justify-center">
              <FileText className="w-6 h-6 text-indigo-200" />
            </div>
            <div className="h-1.5 w-4/5 rounded bg-white/[0.18]" />
            <div className="h-1.5 w-3/5 rounded bg-white/[0.1]" />
          </div>
          <div className="col-span-7 p-3 rounded-xl border border-white/[0.08] bg-[#0B1120] space-y-2">
            <p className="text-[11px] font-semibold text-cyan-200">Structured Output</p>
            <div className="space-y-1.5">
              <div className="flex justify-between text-[10px] text-[#94A3B8] border-b border-white/[0.07] pb-1">
                <span>Item</span>
                <span>Amount</span>
              </div>
              {[
                ['Cloud Compute', '₹12,400'],
                ['API Gateway', '₹4,200'],
                ['Analytics Suite', '₹2,800'],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between text-[11px] text-[#E2E8F0] tabular-nums-strict">
                  <span>{k}</span>
                  <span className="font-mono text-emerald-300">{v}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {[
            { label: 'PDF', icon: FileText, color: 'text-rose-300' },
            { label: 'Excel', icon: FileSpreadsheet, color: 'text-emerald-300' },
            { label: 'Slides', icon: Presentation, color: 'text-amber-300' },
          ].map((fmt) => {
            const Icon = fmt.icon;
            return (
              <div
                key={fmt.label}
                className="px-3 py-2 rounded-lg border border-white/[0.08] bg-[#0B1120] flex items-center justify-center gap-1.5 text-[11px] font-semibold text-[#E2E8F0]"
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
      <div className="space-y-3">
        <div className="p-3.5 rounded-xl border border-white/[0.08] bg-[#0B1120] flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-[#F8FAFC]">Health Overview</p>
            <p className="text-[11px] text-[#94A3B8]">Desktop &amp; mobile crawl checks</p>
          </div>
          <span className="text-2xl font-bold font-mono text-emerald-300 tabular-nums-strict">
            92<span className="text-xs text-[#94A3B8]">/100</span>
          </span>
        </div>
        <div className="space-y-2.5">
          {[
            { label: 'Core Metadata', pct: 95, color: 'bg-emerald-400' },
            { label: 'Structured Schema', pct: 100, color: 'bg-cyan-400' },
            { label: 'AI Brand Visibility', pct: 74, color: 'bg-indigo-400' },
          ].map((bar) => (
            <div key={bar.label} className="space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="text-[#CBD5E1]">{bar.label}</span>
                <span className="font-mono text-[#94A3B8] tabular-nums-strict">{bar.pct}%</span>
              </div>
              <div className="h-1.5 rounded-full bg-white/[0.07] overflow-hidden">
                <div className={`h-full rounded-full ${bar.color}`} style={{ width: `${bar.pct}%` }} />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="relative rounded-xl overflow-hidden border border-white/[0.1] h-[196px]">
      <Image
        src={BRAND.heroImage}
        alt="Astras AI Architecture Preview"
        fill
        priority
        sizes="(max-width: 1024px) 100vw, 40vw"
        className="object-cover scale-105 saturate-[1.08]"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-[#05070E] via-[#05070E]/45 to-transparent" />
      <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2 p-2.5 rounded-lg bg-[#05070E]/85 backdrop-blur-md border border-white/[0.12]">
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
          <span className="text-[11px] font-semibold text-[#F8FAFC] truncate">
            Responsive HTML5 concept ready
          </span>
        </div>
        <span className="text-[10px] font-mono text-emerald-300 shrink-0">Exportable</span>
      </div>
    </div>
  );
}

export default function ObsidianHero() {
  const [activeTab, setActiveTab] = useState<PreviewTab>('agent');

  return (
    <section
      id="home"
      className="relative z-10 max-w-7xl mx-auto px-5 md:px-8 pt-28 md:pt-36 pb-20"
    >
      <div className="grid lg:grid-cols-12 gap-12 lg:gap-10 items-center">
        {/* Left Column */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
          className="lg:col-span-6 space-y-7"
        >
          <EnterpriseEyebrow label={BRAND.badge} tone="cyan" />

          <h1 className="font-bold text-4xl sm:text-5xl xl:text-[4.15rem] leading-[1.04] tracking-[-0.045em] text-[#F8FAFC]">
            Enterprise <span className="aurora-text">AI Systems</span> engineered to multiply your
            growth
          </h1>

          <p className="text-base sm:text-[17px] text-[#94A3B8] max-w-xl leading-relaxed">
            High-converting <span className="text-cyan-200 font-medium">AI Websites</span>,
            cross-platform <span className="text-indigo-200 font-medium">Mobile Apps</span>, and
            autonomous <span className="text-fuchsia-200 font-medium">AI Workspaces</span> — built
            with production security and precision speed.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link
              href="/contact"
              className="aurora-btn group px-6 py-3.5 rounded-full text-sm font-semibold inline-flex items-center gap-2"
            >
              Start Your Project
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
              className="px-4 py-3 text-sm font-medium text-[#CBD5E1] hover:text-white inline-flex items-center gap-1.5 transition-colors"
            >
              <MessageCircle className="w-4 h-4 text-emerald-400" />
              WhatsApp
            </a>
          </div>

          {/* Interactive Product Dock */}
          <div className="pt-3 space-y-2.5">
            <p className="text-[11px] font-mono uppercase tracking-[0.18em] text-[#94A3B8]">
              Explore Live Suite
            </p>
            <div className="flex flex-wrap gap-2">
              {SUITE_DOCK.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="group inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-white/[0.09] bg-[#090D19]/90 hover:border-cyan-400/45 hover:bg-[#11182C] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] text-xs font-medium text-[#E2E8F0] transition-all"
                >
                  <StudioMark kind={item.kind} className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                  <ArrowUpRight className="w-3 h-3 text-[#94A3B8] group-hover:text-cyan-300 transition-colors" />
                </Link>
              ))}
            </div>
          </div>
        </motion.div>

        {/* Right Column: Interactive Product Command Deck */}
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 16 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.75, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
          className="lg:col-span-6"
        >
          <div className="aurora-card-frame rounded-[24px] p-[1.5px] shadow-[0_32px_90px_-18px_rgba(79,70,229,0.34),0_0_40px_rgba(34,211,238,0.1)]">
            <WindowChrome
              title="Astras Workspace"
              subtitle="astrasai.in/agent"
              badge="Live"
              className="rounded-[22.5px] border-0 shadow-none"
            >
              <div className="p-5 sm:p-6 space-y-5 bg-[#070B15]">
                {/* Tab Switcher */}
                <div className="grid grid-cols-4 gap-1.5 p-1 rounded-xl ent-well">
                  {PREVIEW_TABS.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setActiveTab(t.id)}
                      className={`px-2.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all ${
                        activeTab === t.id
                          ? 'bg-[#141D35] text-[#F8FAFC] border border-white/[0.12] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]'
                          : 'text-[#94A3B8] hover:text-[#E2E8F0]'
                      }`}
                    >
                      <StudioMark kind={t.kind} className="w-4 h-4 shrink-0 hidden sm:block" />
                      <span>{t.label}</span>
                    </button>
                  ))}
                </div>

                {/* Live Panel */}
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

                {/* Footer action bar */}
                <div className="pt-3 border-t border-white/[0.07] flex items-center justify-between gap-3">
                  <span className="text-[11px] font-mono text-[#94A3B8]">
                    Enterprise-grade · Role-protected
                  </span>
                  <Link
                    href={
                      activeTab === 'docs'
                        ? '/tools/doc-studio'
                        : activeTab === 'seo'
                          ? '/tools/seo-snapshot'
                          : activeTab === 'builder'
                            ? '/demo-preview'
                            : '/agent'
                    }
                    className="text-xs font-semibold text-cyan-300 hover:text-white inline-flex items-center gap-1 transition-colors"
                  >
                    Open workspace <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            </WindowChrome>
          </div>
        </motion.div>
      </div>

      {/* Precision KPI Ribbon */}
      <div className="mt-16 rounded-2xl ent-panel overflow-hidden">
        <div className="grid grid-cols-2 md:grid-cols-4 divide-x divide-y md:divide-y-0 divide-white/[0.07]">
          {METRICS.map((item) => (
            <div key={item.v} className="px-6 py-5 text-center md:text-left relative">
              <div
                className={`text-2xl font-bold font-mono tabular-nums-strict tracking-tight bg-gradient-to-r ${item.cls} bg-clip-text text-transparent`}
              >
                {item.k}
              </div>
              <div className="text-xs text-[#94A3B8] mt-1">{item.v}</div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
