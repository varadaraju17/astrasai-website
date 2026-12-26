'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowRight,
  ArrowUpRight,
  Shield,
  Brain,
  Zap,
  Globe,
  Layers,
  Sparkles,
  Mail,
  Phone,
  MapPin,
  CheckCircle2,
} from 'lucide-react';
import { BRAND, BUSINESS_SERVICES, INDIVIDUAL_SERVICES, FEATURES } from '@/data/siteData';
import {
  ProcessSection,
  PricingSection,
  FaqSection,
  WorkingContactForm,
} from '@/components/features/home/HomeSections';
import ObsidianHero from '@/components/features/home/ObsidianHero';
import HomePillarsSection from '@/components/features/home/HomePillarsSection';
import TestimonialsSection from '@/components/features/home/TestimonialsSection';

const FEATURE_ICONS = [Brain, Shield, Zap, Globe, Layers, Sparkles];

export default function ObsidianHome() {
  const [suite, setSuite] = useState<'business' | 'individual'>('business');
  const [activeFeature, setActiveFeature] = useState(0);
  const services = suite === 'business' ? BUSINESS_SERVICES : INDIVIDUAL_SERVICES;

  return (
    <div className="relative overflow-x-hidden text-[#07212B]">
      <ObsidianHero />

      <HomePillarsSection />

      {/* CAPABILITIES — Frosted Glass Card Grid */}
      <section
        id="services"
        className="relative py-20 border-y border-[#07212B]/10 bg-white/40 backdrop-blur-sm"
      >
        <div className="max-w-[1260px] mx-auto px-5 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
            <div className="space-y-2">
              <p className="text-xs font-mono uppercase tracking-[0.16em] text-[#0C7C92]">
                [03] · Agency Services
              </p>
              <h2 className="font-bold text-3xl sm:text-4xl tracking-[-0.035em] text-[#07212B]">
                Shipped by engineers,{' '}
                <span className="font-editorial italic font-normal text-[#0C7C92]">powered</span> by
                AI.
              </h2>
            </div>

            <div className="inline-flex p-1 rounded-xl glass-surface self-start">
              {(['business', 'individual'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setSuite(tab)}
                  className={`relative px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    suite === tab ? 'text-white' : 'text-[#385763] hover:text-[#07212B]'
                  }`}
                >
                  {suite === tab && (
                    <motion.span
                      layoutId="home-services-tab"
                      className="absolute inset-0 rounded-lg bg-[#07212B]"
                      transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                    />
                  )}
                  <span className="relative z-10">
                    {tab === 'business' ? 'Brahmastra AI (9)' : 'Sudarshana Chakra (3)'}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={suite}
              initial={false}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18 }}
              className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4"
            >
              {services.map((s, idx) => {
                const cardVariant =
                  idx % 3 === 0
                    ? 'porcelain-sky'
                    : idx % 3 === 1
                      ? 'porcelain-mint'
                      : 'porcelain-amber';
                const badgeTint =
                  idx % 3 === 0
                    ? 'bg-sky-100/90 text-sky-700 border-sky-200/80'
                    : idx % 3 === 1
                      ? 'bg-emerald-100/90 text-emerald-700 border-emerald-200/80'
                      : 'bg-amber-100/90 text-amber-800 border-amber-200/80';
                const linkTone =
                  idx % 3 === 0
                    ? 'text-sky-600 group-hover:text-sky-700'
                    : idx % 3 === 1
                      ? 'text-emerald-600 group-hover:text-emerald-700'
                      : 'text-amber-600 group-hover:text-amber-700';
                return (
                  <Link
                    key={s.id}
                    href={s.href}
                    className={`group relative rounded-2xl flex flex-col overflow-hidden hover:-translate-y-0.5 ${cardVariant}`}
                  >
                    <div className="relative aspect-[16/9] overflow-hidden bg-[#F1F7FA] border-b border-slate-200/70">
                      <Image
                        src={s.image}
                        alt={s.title}
                        fill
                        sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                        className="object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                      <span className="absolute bottom-2.5 left-3 px-2 py-0.5 rounded-md bg-white/95 backdrop-blur-md border border-slate-200 font-mono text-[10px] font-bold text-slate-800">
                        {s.num}
                      </span>
                    </div>
                    <div className="p-5 flex flex-col flex-1 gap-2.5">
                      <span
                        className={`w-fit px-2.5 py-0.5 rounded-full border text-[10px] font-mono font-semibold ${badgeTint}`}
                      >
                        {s.meta}
                      </span>
                      <h3 className="font-bold text-[16px] text-slate-900 leading-snug">
                        {s.title}
                      </h3>
                      <p className="text-[13px] text-slate-600 leading-relaxed flex-1 line-clamp-2">
                        {s.desc}
                      </p>
                      <span
                        className={`pt-2.5 mt-1 border-t border-slate-200/70 text-xs font-semibold inline-flex items-center justify-between ${linkTone}`}
                      >
                        <span>Explore solution</span>
                        <ArrowUpRight className="w-4 h-4 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                      </span>
                    </div>
                  </Link>
                );
              })}
            </motion.div>
          </AnimatePresence>
        </div>
      </section>

      {/* FEATURES — Interactive Split Matrix */}
      <section id="features" className="relative py-20 border-b border-[#07212B]/10">
        <div className="max-w-[1260px] mx-auto px-5 sm:px-6 lg:px-8">
          <div className="max-w-xl mb-10 space-y-2">
            <p className="text-xs font-mono uppercase tracking-[0.16em] text-[#0C7C92]">
              [04] · Why Astras AI
            </p>
            <h2 className="font-bold text-3xl sm:text-4xl tracking-[-0.035em] text-[#07212B]">
              Engineered for{' '}
              <span className="font-editorial italic font-normal text-[#C97A1B]">reliability</span>{' '}
              &amp; speed.
            </h2>
          </div>

          <div className="grid lg:grid-cols-12 rounded-2xl glass-surface overflow-hidden">
            <div className="lg:col-span-7 grid sm:grid-cols-2 border-b lg:border-b-0 lg:border-r border-[#07212B]/10">
              {FEATURES.map((f, idx) => {
                const Icon = FEATURE_ICONS[idx];
                const isActive = activeFeature === idx;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setActiveFeature(idx)}
                    className={`p-5 text-left border-b border-r border-[#07212B]/10 transition-colors relative ${
                      isActive ? 'bg-[#EFF5F7]/90' : 'hover:bg-[#EFF5F7]/50'
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="feature-active-bar"
                        className="absolute left-0 top-0 bottom-0 w-[3px] bg-[#0C7C92]"
                        transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                      />
                    )}
                    <div className="flex items-center justify-between mb-3">
                      <span
                        className={`w-8 h-8 rounded-lg border flex items-center justify-center ${
                          isActive
                            ? 'border-[#07212B] bg-[#07212B] text-white'
                            : 'border-[#07212B]/10 bg-white/80 text-[#0C7C92]'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                      </span>
                      <span className="text-[11px] font-mono text-[#5B7883]">{f.num}</span>
                    </div>
                    <h3 className="font-bold text-[#07212B] text-[15px] mb-1">{f.title}</h3>
                    <p className="text-[13px] text-[#466570] leading-relaxed">{f.desc}</p>
                  </button>
                );
              })}
            </div>

            <div className="lg:col-span-5 relative min-h-[360px] flex flex-col justify-end overflow-hidden bg-[#07212B]">
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeFeature}
                  initial={false}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.22 }}
                  className="absolute inset-0"
                >
                  <Image
                    src={FEATURES[activeFeature].image}
                    alt={FEATURES[activeFeature].title}
                    fill
                    sizes="(max-width: 1024px) 100vw, 42vw"
                    className="object-cover opacity-55"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#07212B] via-[#07212B]/80 to-transparent" />
                </motion.div>
              </AnimatePresence>

              <div className="relative z-10 p-7 space-y-4">
                <p className="text-[11px] font-mono text-[#E3A148] uppercase tracking-[0.14em]">
                  {FEATURES[activeFeature].benefit}
                </p>
                <p className="font-editorial italic text-2xl text-white font-normal leading-snug">
                  &ldquo;{FEATURES[activeFeature].metaphor}&rdquo;
                </p>
                <ul className="grid grid-cols-2 gap-2 pt-3 border-t border-white/15">
                  {FEATURES[activeFeature].points.map((pt) => (
                    <li key={pt} className="flex items-center gap-2 text-xs text-[#D5E9EF]">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-[#6DE4F2]" />
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      </section>

      <ProcessSection />
      <PricingSection />
      <TestimonialsSection />
      <FaqSection />

      {/* Editorial Petrol CTA Band */}
      <section className="max-w-[1260px] mx-auto px-5 sm:px-6 lg:px-8 py-10">
        <div className="petrol-panel rounded-[28px] p-7 sm:p-11 text-white flex flex-wrap items-center justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <p className="font-mono text-xs uppercase tracking-[0.16em] text-[#E3A148]">
              Ready when you are
            </p>
            <h2 className="text-2xl sm:text-4xl font-bold tracking-[-0.03em]">
              Let&apos;s design your next{' '}
              <span className="font-editorial italic font-normal text-[#6DE4F2]">unfair</span>{' '}
              advantage.
            </h2>
            <p className="text-xs sm:text-sm text-[#BDD6DF]">
              Book a discovery call or generate a live website concept right now.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/contact"
              className="px-5 py-3 rounded-xl text-xs font-semibold bg-white text-[#07212B] hover:bg-[#EFF5F7] transition-colors inline-flex items-center gap-1.5"
            >
              Start a Project <ArrowRight className="w-3.5 h-3.5" />
            </Link>
            <Link
              href="/demo-preview"
              className="px-5 py-3 rounded-xl text-xs font-semibold border border-white/25 text-white hover:bg-white/10 transition-colors"
            >
              Try Website Builder
            </Link>
          </div>
        </div>
      </section>

      {/* CONTACT */}
      <section id="contact" className="relative py-20">
        <div className="max-w-[1260px] mx-auto px-5 sm:px-6 lg:px-8 grid lg:grid-cols-12 gap-12 items-start">
          <div className="lg:col-span-5 space-y-6">
            <p className="text-xs font-mono uppercase tracking-[0.16em] text-[#0C7C92]">
              [05] · Get Started
            </p>
            <h2 className="font-bold text-3xl sm:text-5xl tracking-[-0.04em] text-[#07212B] leading-[1.06]">
              Ready to build something{' '}
              <span className="font-editorial italic font-normal text-[#0C7C92]">
                extraordinary?
              </span>
            </h2>
            <p className="text-[#385763] text-[15px] leading-relaxed">
              Share your idea, timeline, or goals. We&apos;ll reply with a clear roadmap and fixed
              estimate.
            </p>
            <div className="space-y-3 pt-2 text-sm">
              <a
                href={`mailto:${BRAND.email}`}
                className="flex items-center gap-3 text-[#07212B] hover:text-[#0C7C92] transition-colors"
              >
                <Mail className="w-4 h-4 text-[#0C7C92]" /> {BRAND.email}
              </a>
              <a
                href="tel:+918197489255"
                className="flex items-center gap-3 text-[#07212B] hover:text-[#0C7C92] transition-colors"
              >
                <Phone className="w-4 h-4 text-[#0C7C92]" /> {BRAND.phone}
              </a>
              <div className="flex items-center gap-3 text-[#385763]">
                <MapPin className="w-4 h-4 text-[#C97A1B]" /> {BRAND.location}
              </div>
            </div>
            <Link
              href="/pricing#estimator"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0C7C92] hover:underline"
            >
              Try interactive cost estimator <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="lg:col-span-7 rounded-2xl glass-surface p-6 sm:p-8">
            <WorkingContactForm />
          </div>
        </div>
      </section>
    </div>
  );
}
