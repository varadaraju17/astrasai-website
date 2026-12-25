'use client';

import React from 'react';
import Image from 'next/image';
import { motion } from 'framer-motion';
import { PILLARS } from '@/data/siteData';
import SpotlightCard from '@/components/features/home/SpotlightCard';

const PILLAR_ACCENTS = [
  { badge: 'text-cyan-700 border-cyan-400/30 bg-cyan-500/10', stat: 'text-cyan-700' },
  { badge: 'text-violet-700 border-violet-400/30 bg-violet-500/10', stat: 'text-violet-700' },
  { badge: 'text-emerald-700 border-emerald-400/30 bg-emerald-500/10', stat: 'text-emerald-700' },
  { badge: 'text-pink-700 border-pink-400/30 bg-pink-500/10', stat: 'text-pink-700' },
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
          <h2 className="font-bold text-3xl sm:text-5xl tracking-[-0.035em] text-[#0F172A] leading-[1.08]">
            Architects of the <span className="aurora-text">Digital Future</span>
          </h2>
        </div>
        <p className="text-[#475569] text-sm sm:text-base max-w-md leading-relaxed">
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
              <SpotlightCard className="group h-full rounded-[24px] border border-slate-900/[0.08] bg-white flex flex-col">
                <div className="relative m-2 mb-0 h-44 rounded-[18px] overflow-hidden bg-[#0F172A]">
                  <Image
                    src={pillar.image}
                    alt=""
                    fill
                    sizes={
                      idx === 0 || idx === 3
                        ? '(max-width: 768px) 100vw, 58vw'
                        : '(max-width: 768px) 100vw, 42vw'
                    }
                    className="object-cover group-hover:scale-105 transition-transform duration-700"
                  />
                  <span className="absolute top-3 left-3 px-3 py-1 rounded-full bg-white/95 border border-slate-900/[0.08] font-mono text-[10px] uppercase tracking-[0.12em] text-[#0F172A]">
                    {pillar.benefit}
                  </span>
                </div>
                <div className="relative z-10 p-7 flex flex-col gap-4 flex-1">
                  <h3 className="font-bold text-2xl sm:text-3xl text-[#0F172A] tracking-tight">
                    {pillar.title}
                  </h3>
                  <p className="text-sm text-[#334155] max-w-lg leading-relaxed">
                    {pillar.description}
                  </p>
                  <div className="flex items-center gap-8 pt-3 border-t border-slate-900/[0.1]">
                    <div>
                      <div className="text-xl font-bold font-mono text-[#0F172A]">
                        {pillar.statPrimary.value}
                      </div>
                      <div className="text-[11px] text-[#475569]">{pillar.statPrimary.label}</div>
                    </div>
                    <div>
                      <div className={`text-xl font-bold font-mono ${accent.stat}`}>
                        {pillar.statSecondary.value}
                      </div>
                      <div className="text-[11px] text-[#475569]">{pillar.statSecondary.label}</div>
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
