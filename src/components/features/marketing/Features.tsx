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
        className="pointer-events-none absolute -top-48 left-1/2 -translate-x-1/2 w-[1100px] h-[520px] opacity-60"
        style={{
          background:
            'radial-gradient(ellipse 60% 55% at 45% 15%, rgba(14,165,233,0.14), rgba(16,185,129,0.08) 45%, rgba(245,158,11,0.06) 70%, transparent 82%)',
          filter: 'blur(60px)',
        }}
      />

      <div className="container-width relative z-10">
        <div className="max-w-3xl mx-auto text-center mb-16 space-y-6">
          <div className="flex justify-center">
            <Breadcrumb items={[{ label: 'Home', href: '/' }, { label: 'Features' }]} />
          </div>

          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-sky-200/80 bg-sky-50/90 text-sky-700 text-xs font-mono uppercase tracking-[0.16em]">
            <span className="w-1.5 h-1.5 rounded-full bg-sky-500" />
            Why Choose Us
          </div>

          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold tracking-[-0.035em] leading-[1.06] text-[#07212B]">
            Engineered for{' '}
            <span className="font-editorial italic font-normal text-[#0C7C92]">Excellence</span>
          </h1>

          <p className="text-base sm:text-lg text-slate-600 leading-relaxed">
            Cutting-edge AI paired with disciplined software engineering to deliver fast, secure,
            and infinitely scalable systems.
          </p>
        </div>

        {/* Interactive Feature Matrix */}
        <div className="grid lg:grid-cols-12 rounded-3xl porcelain-sky overflow-hidden mb-20">
          <div className="lg:col-span-7 grid sm:grid-cols-2 border-b lg:border-b-0 lg:border-r border-slate-200/70">
            {FEATURES.map((f, idx) => {
              const Icon = FEATURE_ICONS[idx];
              const isActive = activeFeature === idx;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setActiveFeature(idx)}
                  className={`p-6 text-left border-b border-r border-slate-200/70 transition-all relative ${
                    isActive ? 'bg-sky-50/90' : 'hover:bg-white/70'
                  }`}
                >
                  {isActive && (
                    <span className="absolute left-0 top-0 bottom-0 w-[3px] bg-gradient-to-b from-sky-500 via-emerald-500 to-amber-500" />
                  )}
                  <div className="flex items-center justify-between mb-3">
                    <Icon className={`w-5 h-5 ${isActive ? 'text-sky-700' : 'text-slate-400'}`} />
                    <span className="text-[11px] font-mono text-slate-500">{f.num}</span>
                  </div>
                  <h2 className="font-semibold text-slate-900 text-base mb-1">{f.title}</h2>
                  <p className="text-xs text-slate-600 leading-relaxed">{f.desc}</p>
                </button>
              );
            })}
          </div>

          <div className="lg:col-span-5 relative min-h-[380px] flex flex-col justify-end overflow-hidden bg-[#07212B]">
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
                  className="object-cover opacity-55"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#07212B] via-[#07212B]/70 to-transparent" />
              </motion.div>
            </AnimatePresence>

            <div className="relative z-10 p-8 space-y-4">
              <p className="text-xs font-mono text-[#E3A148] uppercase tracking-widest">
                {FEATURES[activeFeature].benefit}
              </p>
              <p className="text-lg text-white font-editorial italic leading-relaxed">
                &ldquo;{FEATURES[activeFeature].metaphor}&rdquo;
              </p>
              <ul className="grid grid-cols-2 gap-2 pt-2">
                {FEATURES[activeFeature].points.map((pt) => (
                  <li key={pt} className="flex items-center gap-2 text-xs text-[#E3F2F6]">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#6DE4F2] shrink-0" />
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
