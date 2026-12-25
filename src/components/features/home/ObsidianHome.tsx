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
  TechTrustBar,
  ProcessSection,
  PricingSection,
  FaqSection,
  WorkingContactForm,
} from '@/components/features/home/HomeSections';
import ObsidianHero from '@/components/features/home/ObsidianHero';
import HomePillarsSection from '@/components/features/home/HomePillarsSection';
import SpotlightCard from '@/components/features/home/SpotlightCard';
import TestimonialsSection from '@/components/features/home/TestimonialsSection';

const FEATURE_ICONS = [Brain, Shield, Zap, Globe, Layers, Sparkles];
const FEATURE_COLORS = [
  'text-cyan-300',
  'text-emerald-300',
  'text-amber-300',
  'text-blue-300',
  'text-violet-300',
  'text-pink-300',
];

export default function ObsidianHome() {
  const [suite, setSuite] = useState<'business' | 'individual'>('business');
  const [activeFeature, setActiveFeature] = useState(0);
  const services = suite === 'business' ? BUSINESS_SERVICES : INDIVIDUAL_SERVICES;
  const featured = services[0];
  const rest = services.slice(1);

  return (
    <div className="relative overflow-x-hidden text-[#F5F7FB]">
      <ObsidianHero />

      <TechTrustBar />

      <HomePillarsSection />

      {/* SERVICES */}
      <section id="services" className="relative z-10 max-w-7xl mx-auto px-5 md:px-8 py-20">
        <div className="aurora-divider mb-20" />
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12">
          <div>
            <p className="text-xs font-mono uppercase tracking-[0.2em] aurora-text-cool mb-3 w-fit">
              02 · Our Capabilities
            </p>
            <h2 className="font-bold text-3xl sm:text-5xl tracking-[-0.035em] text-[#F8FAFC]">
              Intelligence <span className="aurora-text">Redefined</span>
            </h2>
          </div>

          <div className="inline-flex p-1 rounded-full border border-white/[0.12] bg-[#0B101C] self-start">
            {(['business', 'individual'] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => setSuite(tab)}
                className={`relative px-5 py-2 rounded-full text-xs font-semibold transition-colors ${
                  suite === tab ? 'text-white' : 'text-[#94A3B8] hover:text-[#F5F7FB]'
                }`}
              >
                {suite === tab && (
                  <motion.span
                    layoutId="home-sapphire-pill"
                    className="absolute inset-0 rounded-full bg-gradient-to-r from-blue-600 via-indigo-500 to-violet-500 shadow-[0_0_20px_rgba(99,102,241,0.45)]"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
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
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.3 }}
            className="space-y-6"
          >
            <SpotlightCard className="rounded-[26px] border border-white/[0.1] bg-[#0B101C] grid lg:grid-cols-12 overflow-hidden">
              <div className="lg:col-span-6 relative min-h-[280px] overflow-hidden">
                <Image
                  src={featured.image}
                  alt={featured.title}
                  fill
                  sizes="(max-width: 1024px) 100vw, 50vw"
                  className="object-cover saturate-[0.82]"
                />
                <div className="absolute inset-0 bg-gradient-to-r from-transparent via-transparent to-[#0B101C] hidden lg:block" />
              </div>
              <div className="lg:col-span-6 p-8 md:p-12 flex flex-col justify-center space-y-5">
                <span className="w-fit px-3 py-1 rounded-full border border-cyan-400/35 bg-gradient-to-r from-cyan-500/15 to-violet-500/15 text-cyan-200 text-xs font-medium">
                  Featured · {featured.meta}
                </span>
                <h3 className="font-bold text-3xl text-[#F5F7FB] tracking-tight">
                  {featured.title}
                </h3>
                <p className="text-[#CBD5E1] text-sm sm:text-base leading-relaxed">
                  {featured.desc}
                </p>
                <div className="pt-2">
                  <Link
                    href={featured.href}
                    className="inline-flex items-center gap-2 text-sm font-semibold text-[#60A5FA] hover:text-[#93C5FD] transition-colors"
                  >
                    Explore capability <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              </div>
            </SpotlightCard>

            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {rest.map((s) => (
                <SpotlightCard
                  key={s.id}
                  className="group rounded-2xl border border-white/[0.08] bg-[#0B101C] flex flex-col overflow-hidden"
                >
                  <div className="relative aspect-[16/10] overflow-hidden border-b border-white/[0.06]">
                    <Image
                      src={s.image}
                      alt={s.title}
                      fill
                      sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
                      className="object-cover saturate-[0.78] group-hover:saturate-100 group-hover:scale-105 transition-all duration-700"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0B101C] via-transparent to-transparent" />
                    <span className="absolute top-3 left-3 text-[10px] font-mono px-2.5 py-1 rounded-full bg-[#05070E]/75 backdrop-blur-md border border-white/10 text-[#CBD5E1]">
                      {s.num}
                    </span>
                  </div>
                  <div className="p-5 flex flex-col flex-1 gap-3">
                    <span className="text-[11px] font-medium text-[#60A5FA]">{s.meta}</span>
                    <h4 className="font-semibold text-base text-[#F5F7FB] leading-snug">
                      {s.title}
                    </h4>
                    <p className="text-xs text-[#94A3B8] leading-relaxed flex-1 line-clamp-3">
                      {s.desc}
                    </p>
                    <Link
                      href={s.href}
                      className="pt-2 text-xs font-semibold text-[#CBD5E1] group-hover:text-[#60A5FA] flex items-center gap-1.5 transition-colors"
                    >
                      Know More <ArrowUpRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </SpotlightCard>
              ))}
            </div>
          </motion.div>
        </AnimatePresence>
      </section>

      {/* FEATURES */}
      <section id="features" className="relative z-10 max-w-7xl mx-auto px-5 md:px-8 py-20">
        <div className="aurora-divider mb-20" />
        <div className="max-w-2xl mb-12">
          <p className="text-xs font-mono uppercase tracking-[0.2em] aurora-text-cool mb-3 w-fit">
            03 · Why Choose Us
          </p>
          <h2 className="font-bold text-3xl sm:text-5xl tracking-[-0.035em] text-[#F8FAFC]">
            Engineered for <span className="aurora-text">Excellence</span>
          </h2>
        </div>

        <div className="grid lg:grid-cols-12 rounded-[26px] border border-white/[0.1] bg-[#0B101C] overflow-hidden shadow-[0_24px_80px_rgba(79,70,229,0.12)]">
          <div className="lg:col-span-7 grid sm:grid-cols-2 border-b lg:border-b-0 lg:border-r border-white/[0.08]">
            {FEATURES.map((f, idx) => {
              const Icon = FEATURE_ICONS[idx];
              const isActive = activeFeature === idx;
              return (
                <button
                  key={f.id}
                  onClick={() => setActiveFeature(idx)}
                  className={`p-6 text-left border-b border-r border-white/[0.06] transition-all relative ${
                    isActive
                      ? 'bg-gradient-to-br from-indigo-500/15 via-[#121A30] to-cyan-500/10'
                      : 'hover:bg-white/[0.03]'
                  }`}
                >
                  {isActive && (
                    <span className="absolute left-0 top-0 bottom-0 w-[2.5px] bg-gradient-to-b from-cyan-400 via-indigo-400 to-pink-400" />
                  )}
                  <div className="flex items-center justify-between mb-3">
                    <Icon
                      className={`w-5 h-5 ${FEATURE_COLORS[idx % FEATURE_COLORS.length]} ${isActive ? 'opacity-100' : 'opacity-70'}`}
                    />
                    <span className="text-[11px] font-mono text-[#94A3B8]">{f.num}</span>
                  </div>
                  <h3 className="font-semibold text-[#F5F7FB] text-base mb-1">{f.title}</h3>
                  <p className="text-xs text-[#94A3B8] leading-relaxed">{f.desc}</p>
                </button>
              );
            })}
          </div>

          <div className="lg:col-span-5 relative min-h-[360px] flex flex-col justify-end overflow-hidden">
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
                <div className="absolute inset-0 bg-gradient-to-t from-[#05070E] via-[#05070E]/[0.68] to-transparent" />
              </motion.div>
            </AnimatePresence>

            <div className="relative z-10 p-8 space-y-4">
              <p className="text-xs font-mono text-[#93C5FD] uppercase tracking-widest">
                {FEATURES[activeFeature].benefit}
              </p>
              <p className="text-lg text-[#F5F7FB] font-medium italic leading-relaxed">
                &ldquo;{FEATURES[activeFeature].metaphor}&rdquo;
              </p>
              <ul className="grid grid-cols-2 gap-2 pt-2">
                {FEATURES[activeFeature].points.map((pt) => (
                  <li key={pt} className="flex items-center gap-2 text-xs text-[#CBD5E1]">
                    <CheckCircle2
                      className={`w-3.5 h-3.5 shrink-0 ${FEATURE_COLORS[activeFeature % FEATURE_COLORS.length]}`}
                    />
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      <ProcessSection />
      <PricingSection />
      <TestimonialsSection />
      <FaqSection />

      {/* CONTACT */}
      <section id="contact" className="relative z-10 max-w-7xl mx-auto px-5 md:px-8 py-20">
        <div className="aurora-divider mb-20" />
        <div className="grid lg:grid-cols-12 gap-12 items-start">
          <div className="lg:col-span-5 space-y-6">
            <p className="text-xs font-mono uppercase tracking-[0.2em] aurora-text-cool w-fit">
              04 · Get In Touch
            </p>
            <h2 className="font-bold text-4xl sm:text-5xl tracking-[-0.035em] text-[#F8FAFC] leading-[1.06]">
              Let&apos;s Build <span className="aurora-text">The Future</span>
            </h2>
            <p className="text-[#94A3B8] text-sm sm:text-base leading-relaxed">
              Ready to transform your business with AI? Connect with us directly or fill out the
              form to get started.
            </p>
            <div className="space-y-4 pt-2 text-sm">
              <a
                href={`mailto:${BRAND.email}`}
                className="flex items-center gap-3 text-[#E2E8F0] hover:text-[#60A5FA] transition-colors"
              >
                <Mail className="w-4 h-4 text-[#60A5FA]" /> {BRAND.email}
              </a>
              <a
                href="tel:+918197489255"
                className="flex items-center gap-3 text-[#E2E8F0] hover:text-[#60A5FA] transition-colors"
              >
                <Phone className="w-4 h-4 text-[#60A5FA]" /> {BRAND.phone}
              </a>
              <div className="flex items-center gap-3 text-[#94A3B8]">
                <MapPin className="w-4 h-4 text-[#60A5FA]" /> {BRAND.location}
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 aurora-card-frame rounded-[27px] p-[1.5px] shadow-[0_24px_80px_rgba(99,102,241,0.18)]">
            <div className="rounded-[25.5px] bg-[#0B101C] p-7 sm:p-9">
              <WorkingContactForm />
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
