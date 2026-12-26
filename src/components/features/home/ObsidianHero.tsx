'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowRight, ArrowUpRight } from 'lucide-react';
import { BRAND, HERO_TAGS } from '@/data/siteData';

type PresetId = 'builder' | 'rag' | 'image' | 'voice';

const HERO_PRESETS: Record<
  PresetId,
  {
    label: string;
    short: string;
    prompt: string;
    badge: string;
    title: string;
    subtitle: string;
    kpi: string;
    chips: string[];
    href: string;
  }
> = {
  builder: {
    label: 'Website Builder',
    short: 'Builder',
    prompt: 'Design a calm luxury dental clinic site with WhatsApp booking',
    badge: 'Live Preview · ~28s',
    title: 'Aura Dental Studio',
    subtitle: 'Precision implants, aligners & smile design crafted with brand-matched layouts.',
    kpi: 'Responsive HTML',
    chips: ['Desktop + Mobile', 'SEO Schema', 'Sandboxed Preview'],
    href: '/demo-preview',
  },
  rag: {
    label: 'RAG Knowledge',
    short: 'RAG',
    prompt: 'Summarize Q4 SLA penalties and cite exact policy clauses',
    badge: 'Verified Sources',
    title: 'Grounded Answer [1][2]',
    subtitle: 'Upload PDFs, spreadsheets & docs to ask questions backed by highlighted verbatim quotes.',
    kpi: 'Cited Q&A',
    chips: ['Private Index', 'Exact Quotes', 'Embed Widget'],
    href: '/tools/rag-sandbox',
  },
  image: {
    label: 'Image & Poster',
    short: 'Image',
    prompt: 'Artisan cold-brew bottle on travertine stone, soft morning light',
    badge: 'HD Studio · 4:5',
    title: 'Campaign Visual Ready',
    subtitle: 'Generate ad scenes, logos & Story frames, then hand off directly into Poster Designer.',
    kpi: '4 Aspect Ratios',
    chips: ['Auto-Enhance', 'Logo Overlay', 'Print PNG'],
    href: '/tools/image-studio',
  },
  voice: {
    label: 'Voice Studio',
    short: 'Voice',
    prompt: 'Transcribe founder meeting note and extract prioritized tasks',
    badge: 'Audio · Ready',
    title: 'Executive Action Brief',
    subtitle: 'Turn voice notes into structured summaries and action items, or generate natural MP3 speech.',
    kpi: 'STT + TTS',
    chips: ['Action Items', 'Summary', 'MP3 Export'],
    href: '/tools/voice-studio',
  },
};

const PRESET_KEYS: PresetId[] = ['builder', 'rag', 'image', 'voice'];

export default function ObsidianHero() {
  const [heroPreset, setHeroPreset] = useState<PresetId>('builder');
  const hp = HERO_PRESETS[heroPreset];

  return (
    <section id="home" className="relative pt-24 sm:pt-28 pb-6 overflow-x-clip">
      <div className="max-w-[1260px] mx-auto px-5 sm:px-6 lg:px-8 pt-4 sm:pt-8 pb-12 sm:pb-16 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
        {/* Left: Editorial × Architectural Hero Copy */}
        <div className="lg:col-span-6 space-y-6">
          <motion.div
            initial={false}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="inline-flex items-center gap-2.5 px-3 py-1.5 rounded-full glass-surface text-xs font-medium text-[#0A5C6E]"
          >
            <span
              className="w-2 h-2 rounded-full bg-[#18C4D8]"
              style={{ boxShadow: '0 0 0 4px rgba(24,196,216,0.2)' }}
            />
            <span>{BRAND.badge}</span>
            <span className="h-3 w-px bg-[#07212B]/15" aria-hidden="true" />
            <span className="font-mono text-[#B06A14] text-[11px]">Est. 2025</span>
          </motion.div>

          <motion.h1
            initial={false}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.04, ease: [0.22, 1, 0.36, 1] }}
            className="text-4xl sm:text-5xl lg:text-[3.55rem] font-bold tracking-[-0.04em] leading-[1.03] text-[#07212B]"
          >
            Digital systems crafted for{' '}
            <span className="font-editorial italic font-normal text-[#0C7C92]">lasting</span>{' '}
            growth.
          </motion.h1>

          <motion.p
            initial={false}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
            className="text-[15px] sm:text-[17px] leading-relaxed text-[#385763] max-w-lg"
          >
            We blend timeless architectural design with live AI engineering — shipping
            high-converting websites, mobile apps, and 11 private workspace studios in weeks, not
            quarters.
          </motion.p>

          {/* Interactive Living Prompt Bar */}
          <motion.div
            initial={false}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.12 }}
            className="glass-surface rounded-2xl p-2 space-y-2 max-w-xl"
          >
            <div className="flex flex-wrap gap-1 px-1">
              {PRESET_KEYS.map((key) => {
                const active = heroPreset === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setHeroPreset(key)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${
                      active
                        ? 'bg-[#07212B] text-white'
                        : 'text-[#3D5E6A] hover:bg-[#07212B]/[0.06] hover:text-[#07212B]'
                    }`}
                  >
                    {HERO_PRESETS[key].label}
                  </button>
                );
              })}
            </div>
            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 bg-white/95 rounded-xl px-3 py-2 border border-[#07212B]/10">
              <span className="font-mono text-xs font-semibold text-[#0C7C92] shrink-0">
                &gt;_
              </span>
              <span className="flex-1 min-w-0 text-xs sm:text-[13px] truncate text-[#07212B]">
                {hp.prompt}
              </span>
              <Link
                href={hp.href}
                className="btn-teal px-4 py-2 rounded-lg text-xs font-semibold shrink-0 inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                Try Live <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </motion.div>

          {/* Classical Swiss Proof Strip */}
          <div className="grid grid-cols-3 gap-4 max-w-md pt-1">
            <div>
              <p className="font-mono text-lg font-bold text-[#07212B] tabular-nums-strict">11</p>
              <p className="text-xs text-[#4F6E79]">Live AI Studios</p>
            </div>
            <div className="border-l border-[#07212B]/15 pl-4">
              <p className="font-mono text-lg font-bold text-[#07212B] tabular-nums-strict">~28s</p>
              <p className="text-xs text-[#4F6E79]">First Preview</p>
            </div>
            <div className="border-l border-[#07212B]/15 pl-4">
              <p className="font-mono text-lg font-bold text-[#0C7C92] tabular-nums-strict">
                1–4 wks
              </p>
              <p className="text-xs text-[#4F6E79]">Web Launches</p>
            </div>
          </div>
        </div>

        {/* Right: Signature Petrol + Glass Layered Stage */}
        <motion.div
          initial={false}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
          className="lg:col-span-6 relative"
        >
          <div
            aria-hidden="true"
            className="hidden sm:block absolute -inset-4 rounded-[32px] pointer-events-none blur-2xl"
            style={{
              background:
                'radial-gradient(circle at 70% 25%, rgba(24,196,216,0.28), transparent 60%), radial-gradient(circle at 20% 80%, rgba(217,130,30,0.16), transparent 60%)',
            }}
          />

          <div className="relative petrol-panel rounded-[26px] p-5 sm:p-6 text-white space-y-5">
            {/* Window Chrome */}
            <div className="flex items-center justify-between border-b border-white/10 pb-3.5">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-2.5 h-2.5 rounded-full bg-white/20" />
                <span className="w-2.5 h-2.5 rounded-full bg-white/20" />
                <span className="w-2.5 h-2.5 rounded-full bg-[#18C4D8]" />
                <span className="ml-2 font-mono text-xs text-[#9CC6D1] truncate">
                  astrasai.in / {heroPreset}
                </span>
              </div>
              <Link
                href={hp.href}
                className="px-2.5 py-0.5 rounded-full text-[11px] font-mono bg-[#18C4D8]/15 text-[#6DE4F2] border border-[#18C4D8]/30 inline-flex items-center gap-1 shrink-0 hover:bg-[#18C4D8]/25 transition-colors"
              >
                {hp.badge}
                <ArrowUpRight className="w-3 h-3" />
              </Link>
            </div>

            {/* Dynamic Output Card */}
            <AnimatePresence mode="wait">
              <motion.div
                key={heroPreset}
                initial={false}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16 }}
                className="rounded-2xl p-5 space-y-3 bg-white/[0.06] border border-white/15"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-mono text-[11px] uppercase tracking-wider text-[#E3A148]">
                      {hp.label}
                    </p>
                    <h2 className="text-xl sm:text-2xl font-bold mt-1 tracking-tight text-white">
                      {hp.title}
                    </h2>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg text-[11px] font-semibold shrink-0 bg-white/10 text-white">
                    {hp.kpi}
                  </span>
                </div>
                <p className="text-xs sm:text-sm leading-relaxed text-[#CBE2E9]">{hp.subtitle}</p>
                <div className="flex flex-wrap gap-2 pt-1">
                  {hp.chips.map((ch) => (
                    <span
                      key={ch}
                      className="px-2.5 py-1 rounded-md text-[11px] font-mono bg-[#07212B]/70 border border-white/15 text-[#E3F2F6]"
                    >
                      {ch}
                    </span>
                  ))}
                </div>
              </motion.div>
            </AnimatePresence>

            <div className="h-px brass-rule" aria-hidden="true" />

            {/* Workspace Dock */}
            <div className="grid grid-cols-4 gap-2 text-center">
              {PRESET_KEYS.map((key) => {
                const active = heroPreset === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setHeroPreset(key)}
                    className={`py-2 px-1 rounded-xl text-xs font-medium transition-all ${
                      active
                        ? 'bg-white text-[#07212B] font-semibold shadow-sm'
                        : 'text-[#B4D4DD] hover:bg-white/10'
                    }`}
                  >
                    {HERO_PRESETS[key].short}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Enterprise Guardrail Seal — positioned cleanly below card (no button overlap) */}
          <div className="mt-4 flex sm:inline-flex glass-surface rounded-2xl px-4 py-2.5 items-center gap-3">
            <div className="w-8 h-8 rounded-lg flex items-center justify-center font-mono text-[11px] font-bold bg-[#0C7C92]/15 text-[#0C7C92] border border-[#0C7C92]/25 shrink-0">
              24/7
            </div>
            <div className="leading-tight">
              <p className="text-xs font-bold text-[#07212B]">Enterprise Guardrails</p>
              <p className="text-[11px] text-[#4F6E79]">RBAC · Redis · Auto-Failover</p>
            </div>
          </div>
        </motion.div>
      </div>

      {/* Capability Marquee Strip with Warm Heritage Brass Dots */}
      <div className="mt-4 border-y border-[#07212B]/10 bg-white/55 backdrop-blur-sm py-3 overflow-hidden">
        <div className="animate-marquee flex items-center gap-9">
          {[...HERO_TAGS, ...HERO_TAGS, ...HERO_TAGS].map((tag, idx) => (
            <span
              key={`${tag}-${idx}`}
              className="text-xs font-mono uppercase tracking-[0.14em] text-[#3C5D68] whitespace-nowrap inline-flex items-center gap-3"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-[#C97A1B]" />
              {tag}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
