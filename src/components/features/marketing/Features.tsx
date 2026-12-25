'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Zap,
  Shield,
  Brain,
  Globe,
  Layers,
  Sparkles,
  CheckCircle2,
  ArrowRight,
} from 'lucide-react';
import { FEATURES } from '@/data/siteData';
import Breadcrumb from '@/components/ui/Breadcrumb';

const FEATURE_ICONS = [Brain, Shield, Zap, Globe, Layers, Sparkles];

export default function Features() {
  const [activeFeature, setActiveFeature] = useState(0);

  return (
    <section className="min-h-screen text-[#0F172A] pt-32 pb-24 relative overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-48 left-1/2 -translate-x-1/2 w-[1100px] h-[540px] opacity-[0.17]"
        style={{
          background:
            'radial-gradient(ellipse 60% 55% at 50% 10%, rgba(59,130,246,0.55), transparent 78%)',
          filter: 'blur(80px)',
        }}
      />

      <div className="container-width relative z-10">
        <div className="max-w-3xl mx-auto text-center mb-16 space-y-6">
          <div className="flex justify-center">
            <Breadcrumb items={[{ label: 'Home', href: '/' }, { label: 'Features' }]} />
          </div>

          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-[#3B82F6]/30 bg-[#F3F5FA] text-[#4F46E5] text-xs font-mono uppercase tracking-[0.16em]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#60A5FA]" />
            Why Choose Us
          </div>

          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold tracking-[-0.035em] leading-[1.06] text-[#0F172A]">
            Engineered for <span className="aurora-text">Excellence</span>
          </h1>

          <p className="text-base sm:text-lg text-[#475569] leading-relaxed">
            Cutting-edge AI paired with disciplined software engineering to deliver fast, secure,
            and infinitely scalable systems.
          </p>
        </div>

        {/* Interactive Feature Matrix */}
        <div className="grid lg:grid-cols-12 rounded-[26px] border border-slate-900/[0.08] bg-[#F3F5FA] overflow-hidden mb-20">
          <div className="lg:col-span-7 grid sm:grid-cols-2 border-b lg:border-b-0 lg:border-r border-slate-900/[0.08]">
            {FEATURES.map((f, idx) => {
              const Icon = FEATURE_ICONS[idx];
              const isActive = activeFeature === idx;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setActiveFeature(idx)}
                  className={`p-6 text-left border-b border-r border-slate-900/[0.08] transition-all relative ${
                    isActive ? 'bg-[#F3F5FA]' : 'hover:bg-slate-900/[0.03]'
                  }`}
                >
                  {isActive && (
                    <span className="absolute left-0 top-0 bottom-0 w-[2.5px] bg-gradient-to-b from-cyan-400 via-indigo-400 to-pink-400" />
                  )}
                  <div className="flex items-center justify-between mb-3">
                    <Icon className={`w-5 h-5 ${isActive ? 'text-[#2563EB]' : 'text-[#475569]'}`} />
                    <span className="text-[11px] font-mono text-[#475569]">{f.num}</span>
                  </div>
                  <h2 className="font-semibold text-[#0F172A] text-base mb-1">{f.title}</h2>
                  <p className="text-xs text-[#475569] leading-relaxed">{f.desc}</p>
                </button>
              );
            })}
          </div>

          <div className="lg:col-span-5 relative min-h-[380px] flex flex-col justify-end overflow-hidden">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeFeature}
                initial={{ opacity: 0, scale: 1.03 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.35 }}
                className="absolute inset-0"
              >
                <Image
                  src={FEATURES[activeFeature].image}
                  alt={FEATURES[activeFeature].title}
                  fill
                  sizes="(max-width: 1024px) 100vw, 42vw"
                  className="object-cover opacity-65 saturate-[0.75]"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-white via-white/[0.68] to-transparent" />
              </motion.div>
            </AnimatePresence>

            <div className="relative z-10 p-8 space-y-4">
              <p className="text-xs font-mono text-[#4F46E5] uppercase tracking-widest">
                {FEATURES[activeFeature].benefit}
              </p>
              <p className="text-lg text-[#0F172A] font-medium italic leading-relaxed">
                &ldquo;{FEATURES[activeFeature].metaphor}&rdquo;
              </p>
              <ul className="grid grid-cols-2 gap-2 pt-2">
                {FEATURES[activeFeature].points.map((pt) => (
                  <li key={pt} className="flex items-center gap-2 text-xs text-[#334155]">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        <div className="text-center">
          <Link
            href="/contact"
            className="aurora-btn inline-flex items-center gap-2 px-8 py-3.5 rounded-full text-sm font-semibold"
          >
            Start Your Project <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>
    </section>
  );
}
