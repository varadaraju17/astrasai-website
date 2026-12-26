'use client';

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowUpRight, ArrowRight } from 'lucide-react';
import { businessServices, individualServices, type ServiceData } from '@/data/servicesCatalog';

const serviceSlugs: Record<string, string> = {
  'web-dev': 'ai-website-development',
  'app-dev': 'mobile-app-development',
  'software-dev': 'custom-software',
  'ai-ads': 'digital-marketing',
  'ai-agents': 'ai-agents',
  'ai-mvp': 'startup-mvp',
  'ai-social': 'social-media',
  'ai-strategy': 'business-automation',
  'ai-seo': 'seo-optimization',
  academic: 'academic-projects',
  profile: 'profile-building',
  career: 'career-mentorship',
};

const ServiceCard = ({ service, index }: { service: ServiceData; index: number }) => {
  const cardVariant =
    index % 3 === 0 ? 'porcelain-sky' : index % 3 === 1 ? 'porcelain-mint' : 'porcelain-amber';
  const badgeTone =
    index % 3 === 0
      ? 'bg-sky-100/90 text-sky-700 border-sky-200/80'
      : index % 3 === 1
        ? 'bg-emerald-100/90 text-emerald-700 border-emerald-200/80'
        : 'bg-amber-100/90 text-amber-800 border-amber-200/80';
  const linkTone =
    index % 3 === 0
      ? 'text-sky-700 group-hover:text-sky-800'
      : index % 3 === 1
        ? 'text-emerald-700 group-hover:text-emerald-800'
        : 'text-amber-700 group-hover:text-amber-800';

  return (
    <motion.div
      initial={false}
      className={`group relative overflow-hidden rounded-2xl flex flex-col h-full hover:-translate-y-0.5 ${cardVariant}`}
    >
      {/* Image */}
      <div className="relative aspect-[16/10] w-full overflow-hidden border-b border-slate-200/70 shrink-0 bg-slate-100">
        <Image
          src={service.image}
          alt={service.title}
          title={service.title}
          fill
          quality={70}
          sizes="(max-width: 640px) 90vw, (max-width: 1024px) 45vw, 30vw"
          className="object-cover saturate-[0.9] group-hover:saturate-100 group-hover:scale-105 transition-all duration-700"
        />
        <span className="absolute top-3 left-3 text-[10px] font-mono font-semibold px-2.5 py-1 rounded-full bg-white/95 backdrop-blur-md border border-slate-200/80 text-slate-800 shadow-sm">
          {String(index + 1).padStart(2, '0')}
        </span>
      </div>

      {/* Content */}
      <div className="relative z-20 p-6 flex flex-col flex-grow gap-3">
        <span className={`inline-flex w-fit items-center px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${badgeTone}`}>
          {service.benefit}
        </span>
        <h3 className="text-lg font-bold text-slate-900 leading-snug">
          {service.title}
        </h3>
        <p className="text-xs sm:text-sm text-slate-600 leading-relaxed flex-grow">
          {service.desc}
        </p>
        <div className="pt-4 mt-auto border-t border-slate-200/70">
          <Link
            href={`/services/${serviceSlugs[service.id] || 'ai-website-development'}`}
            aria-label={`Know more about ${service.title}`}
            className={`text-xs font-semibold flex items-center justify-between transition-colors ${linkTone}`}
          >
            <span>Explore Capability</span>
            <ArrowUpRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </Link>
        </div>
      </div>
    </motion.div>
  );
};

const Services = () => {
  const [activeSuite, setActiveSuite] = useState<'business' | 'individual'>('business');
  const currentServices = activeSuite === 'business' ? businessServices : individualServices;

  return (
    <section
      id="services"
      className="min-h-screen pt-32 pb-24 text-[#0F172A] relative overflow-hidden"
    >
      <div className="container-width relative z-10">
        {/* Header */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-8 mb-14">
          <div className="max-w-2xl space-y-4">
            <div className="inline-flex items-center gap-2 rounded-full bg-sky-50/90 border border-sky-200/80 px-4 py-1.5 text-xs font-mono uppercase tracking-[0.12em] text-sky-700">
              <span className="w-1.5 h-1.5 rounded-full bg-sky-500" />
              Our Capabilities
            </div>
            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold tracking-[-0.04em] leading-[1.06] text-[#07212B]">
              Services Built for{' '}
              <span className="font-editorial italic font-normal text-[#0C7C92]">
                Measurable Growth
              </span>
            </h1>
            <p className="text-base sm:text-lg text-slate-600 leading-relaxed">
              From enterprise AI platforms and autonomous agents to career acceleration—engineered
              in Bangalore for ambitious teams worldwide.
            </p>
          </div>

          <div className="inline-flex p-1 rounded-full border border-slate-200/90 bg-white/90 shadow-sm self-start lg:self-auto">
            {(['business', 'individual'] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveSuite(tab)}
                className={`relative px-5 py-2 rounded-full text-xs font-semibold transition-colors ${
                  activeSuite === tab ? 'text-white' : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                {activeSuite === tab && (
                  <motion.span
                    layoutId="services-page-pill"
                    className="absolute inset-0 rounded-full bg-[#07212B] shadow-sm"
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

        {/* Suite description */}
        <div className="mb-10 flex items-center gap-4">
          <div className="text-xs font-mono uppercase tracking-[0.2em] aurora-text-cool shrink-0">
            {activeSuite === 'business'
              ? 'Brahmastra AI · Ultimate Systems for Business Growth'
              : 'Sudarshana Chakra · Precision Tools for Individual Success'}
          </div>
          <div className="h-px flex-1 aurora-divider" />
        </div>

        {/* Cards Grid */}
        <AnimatePresence mode="wait">
          <motion.div
            key={activeSuite}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.25 }}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6"
          >
            {currentServices.map((service, index) => (
              <ServiceCard key={service.id} service={service} index={index} />
            ))}
          </motion.div>
        </AnimatePresence>

        {/* Bottom CTA */}
        <div className="mt-20 rounded-3xl porcelain-sky p-10 sm:p-14 text-center space-y-5">
          <p className="text-xs font-mono uppercase tracking-[0.2em] text-[#0C7C92] mx-auto w-fit">
            Custom Scope
          </p>
          <h2 className="text-2xl sm:text-4xl font-bold tracking-[-0.03em] text-[#07212B]">
            Not sure which system fits your goals?
          </h2>
          <p className="text-sm sm:text-base text-slate-600 max-w-xl mx-auto leading-relaxed">
            Book a free 30-minute consultation and get a tailored architecture blueprint and
            transparent quote within 24 hours.
          </p>
          <div className="pt-2 flex flex-wrap justify-center gap-3.5">
            <Link
              href="/contact"
              className="aurora-btn px-7 py-3.5 rounded-full text-sm font-semibold inline-flex items-center gap-2"
            >
              Start Your Project <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/pricing"
              className="px-7 py-3.5 rounded-full border border-slate-200/90 bg-white/90 hover:border-sky-300 text-slate-800 text-sm font-medium transition-colors shadow-sm"
            >
              View Pricing
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
};

export default Services;
