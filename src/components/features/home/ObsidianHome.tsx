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
import { IconVessel } from '@/components/ui/EnterpriseUI';

const FEATURE_ICONS = [Brain, Shield, Zap, Globe, Layers, Sparkles];
const FEATURE_TONES = ['cyan', 'emerald', 'amber', 'sapphire', 'violet', 'rose'] as const;

export default function ObsidianHome() {
  const [suite, setSuite] = useState<'business' | 'individual'>('business');
  const [activeFeature, setActiveFeature] = useState(0);
  const services = suite === 'business' ? BUSINESS_SERVICES : INDIVIDUAL_SERVICES;
  const featured = services[0];
  const rest = services.slice(1);

  return (
    <div className="relative overflow-x-hidden text-[#0F172A]">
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
            <h2 className="font-bold text-3xl sm:text-5xl tracking-[-0.035em] text-[#0F172A]">
              Intelligence <span className="aurora-text">Redefined</span>
            </h2>
          </div>

          <div className="inline-flex p-1 rounded-full border border-slate-900/[0.1] bg-[#F3F5FA] self-start">
            {(['business', 'individual'] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => setSuite(tab)}
                className={`relative px-5 py-2 rounded-full text-xs font-semibold transition-colors ${
                  suite === tab ? 'text-[#0F172A]' : 'text-[#475569] hover:text-[#0F172A]'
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
            <SpotlightCard className="rounded-[26px] border border-slate-900/[0.1] bg-[#F3F5FA] grid lg:grid-cols-12 overflow-hidden">
              <div className="lg:col-span-6 relative min-h-[280px] overflow-hidden">
                <Image
                  src={featured.image}
                  alt={featured.title}
                  fill
                  sizes="(max-width: 1024px) 100vw, 50vw"
                  className="object-cover saturate-[0.82]"
                />
                <div className="absolute inset-0 bg-gradient-to-r from-transparent via-transparent to-[#F3F5FA] hidden lg:block" />
              </div>
              <div className="lg:col-span-6 p-8 md:p-12 flex flex-col justify-center space-y-5">
                <span className="w-fit px-3 py-1 rounded-full border border-cyan-400/35 bg-gradient-to-r from-cyan-500/15 to-violet-500/15 text-cyan-200 text-xs font-medium">
                  Featured · {featured.meta}
                </span>
                <h3 className="font-bold text-3xl text-[#0F172A] tracking-tight">
                  {featured.title}
                </h3>
                <p className="text-[#334155] text-sm sm:text-base leading-relaxed">
                  {featured.desc}
                </p>
                <div className="pt-2">
                  <Link
                    href={featured.href}
                    className="inline-flex items-center gap-2 text-sm font-semibold text-[#2563EB] hover:text-[#4F46E5] transition-colors"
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
                  className="group rounded-2xl border border-slate-900/[0.08] bg-[#F3F5FA] flex flex-col overflow-hidden"
                >
                  <div className="relative aspect-[16/10] overflow-hidden border-b border-slate-900/[0.08]">
                    <Image
                      src={s.image}
                      alt={s.title}
                      fill
                      sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
                      className="object-cover saturate-[0.78] group-hover:saturate-100 group-hover:scale-105 transition-all duration-700"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#F3F5FA] via-transparent to-transparent" />
                    <span className="absolute top-3 left-3 text-[10px] font-mono px-2.5 py-1 rounded-full bg-white/75 backdrop-blur-md border border-slate-900/[0.1] text-[#334155]">
                      {s.num}
                    </span>
                  </div>
                  <div className="p-5 flex flex-col flex-1 gap-3">
                    <span className="text-[11px] font-medium text-[#2563EB]">{s.meta}</span>
                    <h4 className="font-semibold text-base text-[#0F172A] leading-snug">
                      {s.title}
                    </h4>
                    <p className="text-xs text-[#475569] leading-relaxed flex-1 line-clamp-3">
                      {s.desc}
                    </p>
                    <Link
                      href={s.href}
                      className="pt-2 text-xs font-semibold text-[#334155] group-hover:text-[#2563EB] flex items-center gap-1.5 transition-colors"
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
          <h2 className="font-bold text-3xl sm:text-5xl tracking-[-0.035em] text-[#0F172A]">
            Engineered for <span className="aurora-text">Excellence</span>
          </h2>
        </div>

        <div className="grid lg:grid-cols-12 rounded-[26px] border border-slate-900/[0.1] bg-[#F3F5FA] overflow-hidden shadow-[0_24px_80px_rgba(79,70,229,0.12)]">
          <div className="lg:col-span-7 grid sm:grid-cols-2 border-b lg:border-b-0 lg:border-r border-slate-900/[0.08]">
            {FEATURES.map((f, idx) => {
              const Icon = FEATURE_ICONS[idx];
              const isActive = activeFeature === idx;
              return (
                <button
                  key={f.id}
                  onClick={() => setActiveFeature(idx)}
                  className={`p-6 text-left border-b border-r border-slate-900/[0.08] transition-all relative ${
                    isActive
                      ? 'bg-gradient-to-br from-indigo-500/15 via-[#F3F5FA] to-cyan-500/10'
                      : 'hover:bg-slate-900/[0.03]'
                  }`}
                >
                  {isActive && (
                    <span className="absolute left-0 top-0 bottom-0 w-[2.5px] bg-gradient-to-b from-cyan-400 via-indigo-400 to-pink-400" />
                  )}
                  <div className="flex items-center justify-between mb-3">
                    <IconVessel tone={FEATURE_TONES[idx % FEATURE_TONES.length]} size="md">
                      <Icon className="w-5 h-5" />
                    </IconVessel>
                    <span className="text-[11px] font-mono text-[#475569]">{f.num}</span>
                  </div>
                  <h3 className="font-semibold text-[#0F172A] text-base mb-1">{f.title}</h3>
                  <p className="text-xs text-[#475569] leading-relaxed">{f.desc}</p>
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
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-cyan-700" />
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
            <h2 className="font-bold text-4xl sm:text-5xl tracking-[-0.035em] text-[#0F172A] leading-[1.06]">
              Let&apos;s Build <span className="aurora-text">The Future</span>
            </h2>
            <p className="text-[#475569] text-sm sm:text-base leading-relaxed">
              Ready to transform your business with AI? Connect with us directly or fill out the
              form to get started.
            </p>
            <div className="space-y-4 pt-2 text-sm">
              <a
                href={`mailto:${BRAND.email}`}
                className="flex items-center gap-3 text-[#334155] hover:text-[#2563EB] transition-colors"
              >
                <Mail className="w-4 h-4 text-[#2563EB]" /> {BRAND.email}
              </a>
              <a
                href="tel:+918197489255"
                className="flex items-center gap-3 text-[#334155] hover:text-[#2563EB] transition-colors"
              >
                <Phone className="w-4 h-4 text-[#2563EB]" /> {BRAND.phone}
              </a>
              <div className="flex items-center gap-3 text-[#475569]">
                <MapPin className="w-4 h-4 text-[#2563EB]" /> {BRAND.location}
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 aurora-card-frame rounded-[27px] p-[1.5px] shadow-[0_24px_80px_rgba(99,102,241,0.18)]">
            <div className="rounded-[25.5px] bg-[#F3F5FA] p-7 sm:p-9">
              <WorkingContactForm />
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
