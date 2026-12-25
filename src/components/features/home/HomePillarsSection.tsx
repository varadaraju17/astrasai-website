'use client';

import React from 'react';
import Image from 'next/image';
import { motion } from 'framer-motion';
import { PILLARS } from '@/data/siteData';
import SpotlightCard from '@/components/features/home/SpotlightCard';

const PILLAR_ACCENTS = [
  { badge: 'text-cyan-200 border-cyan-400/30 bg-cyan-500/10', stat: 'text-cyan-300' },
  { badge: 'text-violet-200 border-violet-400/30 bg-violet-500/10', stat: 'text-violet-300' },
  { badge: 'text-emerald-200 border-emerald-400/30 bg-emerald-500/10', stat: 'text-emerald-300' },
  { badge: 'text-pink-200 border-pink-400/30 bg-pink-500/10', stat: 'text-pink-300' },
];

export default function HomePillarsSection() {
  return (
    <section id="about" className="relative z-10 max-w-7xl mx-auto px-5 md:px-8 py-20">
      <div className="aurora-divider mb-20" />
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12">
        <div className="max-w-2xl">
          <p className="text-xs font-mono uppercase tracking-[0.2em] aurora-text-cool mb-3 w-fit">
            01 · Who We Are
          </p>
          <h2 className="font-bold text-3xl sm:text-5xl tracking-[-0.035em] text-[#F8FAFC] leading-[1.08]">
            Architects of the <span className="aurora-text">Digital Future</span>
          </h2>
        </div>
        <p className="text-[#94A3B8] text-sm sm:text-base max-w-md leading-relaxed">
          Astras AI is an elite innovation studio based in Bangalore. We don&apos;t just build
          software; we forge digital advantages that propel your business forward.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
        {PILLARS.map((pillar, idx) => {
          const span = idx === 0 || idx === 3 ? 'md:col-span-7' : 'md:col-span-5';
          const accent = PILLAR_ACCENTS[idx % PILLAR_ACCENTS.length];
          return (
            <motion.div
              key={pillar.id}
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.5, delay: idx * 0.06 }}
              className={span}
            >
              <SpotlightCard className="group h-full rounded-[24px] border border-white/[0.09] bg-[#0B101C] flex flex-col justify-between min-h-[340px]">
                <Image
                  src={pillar.image}
                  alt={pillar.title}
                  fill
                  sizes={
                    idx === 0 || idx === 3
                      ? '(max-width: 768px) 100vw, 58vw'
                      : '(max-width: 768px) 100vw, 42vw'
                  }
                  className="object-cover opacity-50 saturate-[0.95] group-hover:opacity-65 group-hover:saturate-110 group-hover:scale-105 transition-all duration-700"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#05070E] via-[#05070E]/82 to-[#05070E]/15" />
                <div className="relative z-10 p-7 flex items-center justify-between">
                  <span
                    className={`px-3 py-1 rounded-full backdrop-blur-md border text-[11px] font-medium ${accent.badge}`}
                  >
                    {pillar.benefit}
                  </span>
                  <span className="text-xs font-mono text-[#CBD5E1]">{pillar.index}</span>
                </div>
                <div className="relative z-10 p-7 pt-16 space-y-4">
                  <h3 className="font-bold text-2xl sm:text-3xl text-[#F8FAFC] tracking-tight">
                    {pillar.title}
                  </h3>
                  <p className="text-sm text-[#CBD5E1] max-w-lg leading-relaxed">
                    {pillar.description}
                  </p>
                  <div className="flex items-center gap-8 pt-3 border-t border-white/10">
                    <div>
                      <div className="text-xl font-bold font-mono text-[#F8FAFC]">
                        {pillar.statPrimary.value}
                      </div>
                      <div className="text-[11px] text-[#94A3B8]">{pillar.statPrimary.label}</div>
                    </div>
                    <div>
                      <div className={`text-xl font-bold font-mono ${accent.stat}`}>
                        {pillar.statSecondary.value}
                      </div>
                      <div className="text-[11px] text-[#94A3B8]">{pillar.statSecondary.label}</div>
                    </div>
                  </div>
                </div>
              </SpotlightCard>
            </motion.div>
          );
        })}
      </div>
    </section>
  );
}
