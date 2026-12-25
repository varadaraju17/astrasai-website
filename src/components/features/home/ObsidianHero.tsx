'use client';

import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { motion } from 'framer-motion';
import { ArrowRight, MessageCircle, Sparkles } from 'lucide-react';
import { BRAND, HERO_TAGS } from '@/data/siteData';

const METRICS = [
  { k: '100%', v: 'User Adoption Target', cls: 'from-cyan-300 to-blue-400' },
  { k: '0', v: 'Security Breaches', cls: 'from-emerald-300 to-cyan-300' },
  { k: '256-bit', v: 'Military-Grade Encryption', cls: 'from-indigo-300 to-violet-400' },
  { k: '2–6 Wks', v: 'Average Launch Speed', cls: 'from-violet-300 to-pink-400' },
];

export default function ObsidianHero() {
  return (
    <section
      id="home"
      className="relative z-10 max-w-7xl mx-auto px-5 md:px-8 pt-28 md:pt-36 pb-20"
    >
      <div className="grid lg:grid-cols-12 gap-12 items-center">
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
          className="lg:col-span-7 space-y-7"
        >
          <div className="inline-flex rounded-full p-[1px] bg-gradient-to-r from-cyan-400/50 via-indigo-400/50 to-pink-400/50">
            <div className="inline-flex items-center gap-2 rounded-full bg-[#090D18]/95 px-4 py-1.5 text-xs text-[#E2E8F0]">
              <Sparkles className="w-3.5 h-3.5 text-cyan-300" />
              <span>{BRAND.badge}</span>
            </div>
          </div>

          <h1 className="font-bold text-4xl sm:text-6xl xl:text-[4.25rem] leading-[1.05] tracking-[-0.04em] text-[#F8FAFC]">
            We build <span className="aurora-text">AI-Powered Digital Weapons</span> that multiply
            your growth
          </h1>

          <p className="text-base sm:text-lg text-[#94A3B8] max-w-2xl leading-relaxed">
            High-converting <span className="text-cyan-200 font-medium">AI Websites</span>,
            cross-platform <span className="text-indigo-200 font-medium">Mobile Apps</span>, and
            autonomous <span className="text-fuchsia-200 font-medium">AI Agents</span>. Engineered
            with precision architecture that multiplies your throughput.
          </p>

          <div className="flex flex-wrap items-center gap-3.5 pt-2">
            <Link
              href="/contact"
              className="aurora-btn group px-7 py-3.5 rounded-full text-sm font-semibold flex items-center gap-2"
            >
              Start Your Project
              <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
            </Link>
            <a
              href={BRAND.whatsapp}
              target="_blank"
              rel="noopener noreferrer"
              className="px-7 py-3.5 rounded-full border border-white/[0.16] bg-[#0B101C]/90 backdrop-blur-md text-sm font-medium text-[#F5F7FB] hover:border-cyan-400/55 hover:shadow-[0_0_24px_rgba(34,211,238,0.18)] transition-all flex items-center gap-2"
            >
              <MessageCircle className="w-4 h-4 text-emerald-400" />
              WhatsApp Us
            </a>
            <Link
              href="/demo-preview"
              className="px-5 py-3.5 rounded-full text-sm font-medium text-[#CBD5E1] hover:text-white transition-colors underline decoration-violet-400/50 underline-offset-4 hover:decoration-cyan-300"
            >
              Try Live AI Demo →
            </Link>
          </div>

          <div className="flex flex-wrap gap-2 pt-3">
            {HERO_TAGS.map((tag, i) => {
              const dotColors = [
                'bg-cyan-400',
                'bg-blue-400',
                'bg-violet-400',
                'bg-pink-400',
                'bg-emerald-400',
              ];
              return (
                <span
                  key={tag}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-medium text-[#CBD5E1] border border-white/[0.09] bg-[#0B101C]/80"
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${dotColors[i % dotColors.length]}`} />
                  {tag}
                </span>
              );
            })}
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, scale: 0.94, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.85, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
          className="lg:col-span-5"
        >
          <div className="aurora-card-frame rounded-[28px] p-[1.5px] shadow-[0_32px_100px_rgba(79,70,229,0.28),0_0_50px_rgba(34,211,238,0.12)]">
            <div className="rounded-[26.5px] bg-[#0B101C] overflow-hidden relative">
              <div className="relative aspect-[4/4.3] w-full overflow-hidden">
                <Image
                  src={BRAND.heroImage}
                  alt="Astras AI Neural Architecture"
                  fill
                  priority
                  sizes="(max-width: 1024px) 100vw, 42vw"
                  className="object-cover scale-105 saturate-[1.08] contrast-[1.08]"
                />
                <div className="absolute inset-0 bg-gradient-to-tr from-[#0B101C]/65 via-indigo-950/20 to-fuchsia-950/15" />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0B101C] via-[#0B101C]/20 to-transparent" />

                <div className="absolute top-4 left-4 right-4 flex items-center justify-between">
                  <span className="px-3 py-1 rounded-full bg-[#05070E]/80 backdrop-blur-md border border-white/15 text-[11px] font-mono text-cyan-200">
                    ASTRAS AI STUDIO
                  </span>
                  <span className="px-3 py-1 rounded-full bg-gradient-to-r from-emerald-500/20 to-cyan-500/20 backdrop-blur-md border border-emerald-400/35 text-[11px] text-emerald-200 flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    Enterprise Ready
                  </span>
                </div>

                <div className="absolute bottom-4 left-4 right-4 rounded-2xl bg-[#05070E]/82 backdrop-blur-xl border border-white/[0.12] p-4 grid grid-cols-3 gap-3 text-center">
                  <div>
                    <div className="text-lg font-bold font-mono text-[#F8FAFC]">99.99%</div>
                    <div className="text-[10px] text-[#94A3B8] uppercase tracking-wider">
                      Uptime
                    </div>
                  </div>
                  <div className="border-x border-white/10">
                    <div className="text-lg font-bold font-mono bg-gradient-to-r from-cyan-300 to-blue-400 bg-clip-text text-transparent">
                      60%
                    </div>
                    <div className="text-[10px] text-[#94A3B8] uppercase tracking-wider">
                      Cost Cut
                    </div>
                  </div>
                  <div>
                    <div className="text-lg font-bold font-mono bg-gradient-to-r from-violet-300 to-pink-400 bg-clip-text text-transparent">
                      24/7
                    </div>
                    <div className="text-[10px] text-[#94A3B8] uppercase tracking-wider">
                      AI Agents
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      </div>

      {/* Aurora Hairline Metric Ribbon */}
      <div className="mt-16 rounded-2xl p-[1px] bg-gradient-to-r from-cyan-500/30 via-indigo-500/30 to-pink-500/30">
        <div className="grid grid-cols-2 md:grid-cols-4 rounded-[15px] bg-[#0B101C]/90 backdrop-blur-md overflow-hidden divide-x divide-y md:divide-y-0 divide-white/[0.08]">
          {METRICS.map((item) => (
            <div key={item.v} className="px-6 py-5 text-center md:text-left">
              <div
                className={`text-2xl font-bold font-mono tracking-tight bg-gradient-to-r ${item.cls} bg-clip-text text-transparent`}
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
