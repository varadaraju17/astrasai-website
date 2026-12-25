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
  const [pos, setPos] = useState({ x: 50, y: 50 });
  const [hover, setHover] = useState(false);

  return (
    <motion.div
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: 0.45, delay: index * 0.04 }}
      onMouseMove={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        setPos({
          x: ((e.clientX - rect.left) / rect.width) * 100,
          y: ((e.clientY - rect.top) / rect.height) * 100,
        });
      }}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      className="group relative overflow-hidden rounded-[22px] ent-panel-interactive flex flex-col h-full"
    >
      <div
        className="pointer-events-none absolute inset-0 z-10 transition-opacity duration-500"
        style={{
          opacity: hover ? 1 : 0,
          background: `radial-gradient(400px circle at ${pos.x}% ${pos.y}%, rgba(99,102,241,0.16), rgba(34,211,238,0.1) 40%, rgba(236,72,153,0.07) 65%, transparent 78%)`,
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-0 right-0 h-px z-20 aurora-top-line transition-opacity duration-300"
        style={{ opacity: hover ? 0.9 : 0.3 }}
      />

      {/* Image */}
      <div className="relative aspect-[16/10] w-full overflow-hidden border-b border-slate-900/[0.08] shrink-0 bg-white">
        <Image
          src={service.image}
          alt={service.title}
          title={service.title}
          fill
          quality={70}
          sizes="(max-width: 640px) 90vw, (max-width: 1024px) 45vw, 30vw"
          className="object-cover saturate-[0.78] group-hover:saturate-100 group-hover:scale-105 transition-all duration-700"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#F3F5FA] via-transparent to-transparent" />
        <span className="absolute top-3 left-3 text-[10px] font-mono px-2.5 py-1 rounded-full bg-white/80 backdrop-blur-md border border-slate-900/[0.1] text-[#334155]">
          {String(index + 1).padStart(2, '0')}
        </span>
      </div>

      {/* Content */}
      <div className="relative z-20 p-6 flex flex-col flex-grow gap-3">
        <span className="text-[11px] font-medium text-[#2563EB]">{service.benefit}</span>
        <h3 className="text-lg font-bold text-[#0F172A] group-hover:text-[#0F172A] leading-snug">
          {service.title}
        </h3>
        <p className="text-xs sm:text-sm text-[#475569] leading-relaxed flex-grow">
          {service.desc}
        </p>
        <div className="pt-4 mt-auto border-t border-slate-900/[0.08]">
          <Link
            href={`/services/${serviceSlugs[service.id] || 'ai-website-development'}`}
            aria-label={`Know more about ${service.title}`}
            className="text-xs font-semibold text-[#334155] group-hover:text-[#2563EB] flex items-center justify-between transition-colors"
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
            <div className="inline-flex rounded-full p-[1px] bg-gradient-to-r from-cyan-400/50 via-indigo-400/50 to-pink-400/50">
              <div className="inline-flex items-center gap-2 rounded-full bg-[#F8FAFC]/95 px-4 py-1.5 text-xs text-[#334155]">
                <span className="w-1.5 h-1.5 rounded-full bg-cyan-300" />
                Our Capabilities
              </div>
            </div>
            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold tracking-[-0.04em] leading-[1.06] text-[#0F172A]">
              Services Built for <span className="aurora-text">Measurable Growth</span>
            </h1>
            <p className="text-base sm:text-lg text-[#475569] leading-relaxed">
              From enterprise AI platforms and autonomous agents to career acceleration—engineered
              in Bangalore for ambitious teams worldwide.
            </p>
          </div>

          <div className="inline-flex p-1 rounded-full border border-slate-900/[0.1] bg-[#F3F5FA]/90 self-start lg:self-auto">
            {(['business', 'individual'] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveSuite(tab)}
                className={`relative px-5 py-2 rounded-full text-xs font-semibold transition-colors ${
                  activeSuite === tab ? 'text-[#0F172A]' : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                {activeSuite === tab && (
                  <motion.span
                    layoutId="services-page-pill"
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
        <div className="mt-20 aurora-card-frame rounded-[29px] p-[1.5px] shadow-[0_24px_80px_rgba(99,102,241,0.18)]">
          <div className="rounded-[27.5px] bg-[#F3F5FA] p-10 sm:p-14 text-center space-y-5">
            <p className="text-xs font-mono uppercase tracking-[0.2em] aurora-text-cool mx-auto w-fit">
              Custom Scope
            </p>
            <h2 className="text-2xl sm:text-4xl font-bold tracking-[-0.03em] text-[#0F172A]">
              Not sure which system fits your goals?
            </h2>
            <p className="text-sm sm:text-base text-[#475569] max-w-xl mx-auto leading-relaxed">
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
                className="px-7 py-3.5 rounded-full border border-slate-900/[0.1] bg-white hover:border-cyan-400/50 text-[#0F172A] text-sm font-medium transition-colors"
              >
                View Pricing
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default Services;
