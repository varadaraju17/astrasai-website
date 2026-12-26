'use client';

import React from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { ArrowUpRight } from 'lucide-react';
import { PILLARS } from '@/data/siteData';

export default function HomePillarsSection() {
  return (
    <section id="about" className="relative py-16 sm:py-20">
      <div className="max-w-[1260px] mx-auto px-5 sm:px-6 lg:px-8 space-y-20">
        {/* Asymmetric Modern × Classical Bento Grid */}
        <div className="space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-2 max-w-xl">
              <p className="font-mono text-xs uppercase tracking-[0.16em] text-[#0C7C92]">
                [01] · The Platform &amp; Agency
              </p>
              <h2 className="text-3xl sm:text-4xl font-bold tracking-[-0.03em] text-[#07212B]">
                Four disciplines,{' '}
                <span className="font-editorial italic font-normal text-[#C97A1B]">one</span>{' '}
                unified suite.
              </h2>
            </div>
            <Link
              href="/tools"
              className="px-4 py-2 rounded-xl glass-surface text-xs font-semibold text-[#07212B] hover:border-[#0C7C92]/40 transition-colors inline-flex items-center gap-1"
            >
              Explore all 11 tools <ArrowUpRight className="w-3.5 h-3.5 text-[#0C7C92]" />
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
            {/* Wide Aurora Porcelain Bento Card */}
            <Link
              href="/demo-preview"
              className="md:col-span-7 porcelain-sky rounded-3xl p-6 sm:p-7 flex flex-col justify-between gap-6 group hover:-translate-y-0.5"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-mono font-semibold bg-sky-100/90 text-sky-700 border border-sky-200/80">
                    01 / BUILD
                  </span>
                  <h3 className="text-xl sm:text-2xl font-bold mt-2.5 text-slate-900">
                    AI Websites &amp; Live Concept Generator
                  </h3>
                  <p className="text-sm mt-2 max-w-md text-slate-600 leading-relaxed">
                    Turn a business name and URL into a responsive, brand-matched website preview in
                    under 30 seconds — then scale it into full Next.js production.
                  </p>
                </div>
                <span className="px-3 py-1 rounded-full text-xs font-mono font-semibold bg-white/90 text-sky-700 border border-sky-200/80 shrink-0 shadow-sm">
                  From ₹15K
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {[
                  ['Desktop + Mobile', 'Sandboxed iframe'],
                  ['SEO Ready', 'Schema + OG'],
                  ['1-Click Export', 'Clean HTML'],
                ].map(([t, s]) => (
                  <div
                    key={t}
                    className="rounded-xl p-3 border border-slate-200/80 bg-white/90 shadow-sm"
                  >
                    <p className="text-xs font-semibold text-slate-900">{t}</p>
                    <p className="text-xs mt-0.5 text-slate-500">{s}</p>
                  </div>
                ))}
              </div>
            </Link>

            {/* Tall Deep Petrol Accent Bento */}
            <Link
              href="/tools/rag-sandbox"
              className="md:col-span-5 petrol-panel rounded-3xl p-6 sm:p-7 text-white flex flex-col justify-between gap-6 group hover:-translate-y-0.5 transition-transform"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs text-[#E3A148]">02 / INTELLIGENCE</span>
                  <ArrowUpRight className="w-4 h-4 text-[#6DE4F2] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                </div>
                <h3 className="text-xl font-bold mt-1.5">Private RAG Support Agents</h3>
                <p className="text-sm mt-2 text-[#BDD6DF] leading-relaxed">
                  Upload PDFs, sheets &amp; policies. Deploy cited Q&amp;A widgets with built-in
                  lead capture and eval testing.
                </p>
              </div>
              <div className="rounded-2xl p-3.5 space-y-2 bg-white/[0.07] border border-white/15">
                <div className="flex justify-between text-xs">
                  <span className="text-[#9CC6D1]">Verification Model</span>
                  <span className="font-mono font-semibold text-[#6DE4F2]">Strict Citations</span>
                </div>
                <div className="h-1.5 rounded-full overflow-hidden bg-white/15">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: '92%',
                      background: 'linear-gradient(90deg, #18C4D8, #E3A148)',
                    }}
                  />
                </div>
                <p className="text-xs text-[#A6CBD6]">
                  Workspace-isolated index · Zero data leakage
                </p>
              </div>
            </Link>

            {/* Lower 3 Aurora Porcelain Tiles */}
            <Link
              href="/tools/image-studio"
              className="md:col-span-4 porcelain-amber rounded-3xl p-5 sm:p-6 flex flex-col justify-between gap-4 hover:-translate-y-0.5 group"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-mono font-semibold bg-amber-100/90 text-amber-800 border border-amber-200/80">
                    03 / CREATIVE
                  </span>
                  <ArrowUpRight className="w-4 h-4 text-amber-600 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                </div>
                <h3 className="text-lg font-bold text-slate-900">Image &amp; Poster Studio</h3>
                <p className="text-xs leading-relaxed text-slate-600">
                  Generate HD ad visuals, product scenes &amp; Story frames, then overlay brand logos
                  and export crisp PNG posters.
                </p>
              </div>
            </Link>
            <Link
              href="/tools/doc-studio"
              className="md:col-span-4 porcelain-mint rounded-3xl p-5 sm:p-6 flex flex-col justify-between gap-4 hover:-translate-y-0.5 group"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-mono font-semibold bg-emerald-100/90 text-emerald-700 border border-emerald-200/80">
                    04 / AUTOMATE
                  </span>
                  <ArrowUpRight className="w-4 h-4 text-emerald-600 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                </div>
                <h3 className="text-lg font-bold text-slate-900">Voice, Docs &amp; Operations</h3>
                <p className="text-xs leading-relaxed text-slate-600">
                  Transcribe voice notes, export branded PDF/DOCX/XLSX/PPTX, audit expense CSVs
                  privately, and inspect live URLs.
                </p>
              </div>
            </Link>
            <Link
              href="/services/mobile-app-development"
              className="md:col-span-4 porcelain-sky rounded-3xl p-5 sm:p-6 flex flex-col justify-between gap-4 hover:-translate-y-0.5 group"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-mono font-semibold bg-sky-100/90 text-sky-700 border border-sky-200/80">
                    05 / SCALE
                  </span>
                  <ArrowUpRight className="w-4 h-4 text-sky-600 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                </div>
                <h3 className="text-lg font-bold text-slate-900">Mobile Apps &amp; MVPs</h3>
                <p className="text-xs leading-relaxed text-slate-600">
                  Cross-platform Flutter apps, WhatsApp automation, and full-stack SaaS launches
                  backed by uptime monitoring.
                </p>
              </div>
            </Link>
          </div>
        </div>

        {/* Swiss Architectural 4-Pillar Hairline Grid */}
        <div>
          <div className="max-w-xl mb-8 space-y-2">
            <p className="font-mono text-xs uppercase tracking-[0.16em] text-[#0C7C92]">
              [02] · Engineering Principles
            </p>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-[-0.03em] text-[#07212B]">
              Precision architecture,{' '}
              <span className="font-editorial italic font-normal text-[#0C7C92]">zero</span>{' '}
              shortcuts.
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 glass-surface rounded-2xl overflow-hidden divide-y sm:divide-y-0 sm:divide-x divide-[#07212B]/10">
            {PILLARS.map((pillar) => (
              <motion.div
                key={pillar.id}
                initial={false}
                animate={{ opacity: 1, y: 0 }}
                className="p-6 flex flex-col justify-between gap-7 hover:bg-white/60 transition-colors"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-[11px] font-mono text-[#5B7883]">
                    <span className="text-[#C97A1B]">{pillar.index}</span>
                    <span>{pillar.benefit}</span>
                  </div>
                  <h3 className="text-base font-bold text-[#07212B]">{pillar.title}</h3>
                  <p className="text-[13px] text-[#466570] leading-relaxed">{pillar.description}</p>
                </div>
                <div className="pt-4 border-t border-[#07212B]/10 flex items-center justify-between">
                  <div>
                    <div className="text-lg font-bold font-mono text-[#07212B]">
                      {pillar.statPrimary.value}
                    </div>
                    <div className="text-[11px] text-[#5B7883]">{pillar.statPrimary.label}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-lg font-bold font-mono text-[#0C7C92]">
                      {pillar.statSecondary.value}
                    </div>
                    <div className="text-[11px] text-[#5B7883]">{pillar.statSecondary.label}</div>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
