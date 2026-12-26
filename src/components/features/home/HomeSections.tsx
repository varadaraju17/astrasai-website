'use client';

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Check, ChevronDown } from 'lucide-react';
import { TECH_ECOSYSTEM, PROCESS_STEPS, PRICING_TIERS, FAQS } from '@/data/siteData';

export { WorkingContactForm } from '@/components/features/home/WorkingContactForm';

export function TechTrustBar() {
  return (
    <section className="relative z-10 border-y border-slate-200/80 bg-gradient-to-r from-sky-500/[0.04] via-emerald-500/[0.04] to-amber-500/[0.04]">
      <div className="max-w-7xl mx-auto px-5 md:px-8 py-6 flex flex-col lg:flex-row items-center justify-between gap-4">
        <span className="text-[11px] font-mono uppercase tracking-[0.2em] aurora-text-cool shrink-0">
          Powered By Modern AI Stack
        </span>
        <div className="flex flex-wrap items-center justify-center lg:justify-end gap-x-7 gap-y-2">
          {TECH_ECOSYSTEM.map((item) => (
            <span
              key={item}
              className="text-xs font-medium tracking-wide text-[#334155] hover:text-cyan-800 transition-colors"
            >
              {item}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}

export function ProcessSection() {
  return (
    <section className="relative z-10 py-20">
      <div className="max-w-7xl mx-auto px-5 md:px-8">
        <div className="aurora-divider mb-20" />
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-5 mb-14">
          <div>
            <p className="text-xs font-mono uppercase tracking-[0.2em] aurora-text-cool mb-3 w-fit">
              How We Deliver
            </p>
            <h2 className="text-3xl sm:text-5xl tracking-[-0.035em] font-bold text-[#0F172A]">
              From Concept to <span className="aurora-text">Launch</span>
            </h2>
          </div>
          <p className="text-sm sm:text-base max-w-md leading-relaxed text-[#475569]">
            A disciplined four-stage execution framework built for speed, transparency, and
            enterprise-grade quality.
          </p>
        </div>

        <div className="relative grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
          <div
            aria-hidden="true"
            className="hidden lg:block absolute top-11 left-12 right-12 h-px brass-rule"
          />
          {PROCESS_STEPS.map((item, idx) => {
            const cardVariant =
              idx % 3 === 0
                ? 'porcelain-sky'
                : idx % 3 === 1
                  ? 'porcelain-mint'
                  : 'porcelain-amber';
            const numStyle =
              idx % 3 === 0
                ? 'bg-sky-100/90 text-sky-700 border-sky-200/80'
                : idx % 3 === 1
                  ? 'bg-emerald-100/90 text-emerald-700 border-emerald-200/80'
                  : 'bg-amber-100/90 text-amber-800 border-amber-200/80';
            const pillStyle =
              idx % 3 === 0
                ? 'bg-white/90 text-sky-700 border-sky-200/80'
                : idx % 3 === 1
                  ? 'bg-white/90 text-emerald-700 border-emerald-200/80'
                  : 'bg-white/90 text-amber-800 border-amber-200/80';
            return (
              <motion.div
                key={item.step}
                initial={false}
                className={`relative rounded-2xl p-6 flex flex-col gap-4 hover:-translate-y-0.5 ${cardVariant}`}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`relative z-10 w-10 h-10 rounded-xl border flex items-center justify-center text-xs font-mono font-bold shadow-sm ${numStyle}`}
                  >
                    {item.step}
                  </span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full border text-[11px] font-mono font-semibold ${pillStyle}`}
                  >
                    {item.duration}
                  </span>
                </div>
                <h3 className="font-bold text-lg text-slate-900">{item.title}</h3>
                <p className="text-xs sm:text-sm leading-relaxed text-slate-600">{item.desc}</p>
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export function PricingSection() {
  return (
    <section id="pricing" className="relative z-10 py-20">
      <div className="max-w-7xl mx-auto px-5 md:px-8">
        <div className="aurora-divider mb-20" />
        <div className="text-center max-w-2xl mx-auto mb-14 space-y-3">
          <p className="text-xs font-mono uppercase tracking-[0.2em] aurora-text-cool mx-auto w-fit">
            Transparent Investment
          </p>
          <h2 className="text-3xl sm:text-5xl tracking-[-0.035em] font-bold text-[#0F172A]">
            Clear Pricing, <span className="aurora-text">Zero Surprises</span>
          </h2>
          <p className="text-sm sm:text-base text-[#475569]">
            50% advance, 50% on final delivery · EMI options available for larger builds.
          </p>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5 items-stretch">
          {PRICING_TIERS.map((tier) => (
            <motion.div
              key={tier.name}
              initial={false}
              className={`relative rounded-2xl transition-transform duration-300 hover:-translate-y-1 flex ${
                tier.featured ? 'petrol-panel text-white' : 'glass-surface glass-card-hover'
              }`}
            >
              <div className="relative w-full p-6 flex flex-col gap-5">
                {tier.featured && (
                  <span className="absolute -top-3 left-6 px-3 py-0.5 rounded-full bg-[#E3A148] text-[#07212B] text-[10px] font-bold uppercase tracking-wider shadow-sm">
                    Most Popular
                  </span>
                )}

                <div className="space-y-1.5 pt-1">
                  <h3
                    className={`font-bold text-base ${tier.featured ? 'text-white' : 'text-[#07212B]'}`}
                  >
                    {tier.name}
                  </h3>
                  <div
                    className={`text-2xl font-bold font-mono tracking-tight ${tier.featured ? 'text-[#6DE4F2]' : 'text-[#07212B]'}`}
                  >
                    {tier.price}
                  </div>
                  <div
                    className={`text-[11px] font-mono ${tier.featured ? 'text-[#E3A148]' : 'text-[#0C7C92]'}`}
                  >
                    Timeline: {tier.timeline}
                  </div>
                </div>

                <p
                  className={`text-xs leading-relaxed ${tier.featured ? 'text-[#CBE2E9]' : 'text-[#466570]'}`}
                >
                  {tier.desc}
                </p>

                <ul
                  className={`space-y-2.5 flex-1 pt-3 border-t ${tier.featured ? 'border-white/15' : 'border-[#07212B]/10'}`}
                >
                  {tier.highlights.map((h) => (
                    <li
                      key={h}
                      className={`flex items-start gap-2 text-xs ${tier.featured ? 'text-[#E3F2F6]' : 'text-[#31525E]'}`}
                    >
                      <Check
                        className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${tier.featured ? 'text-[#6DE4F2]' : 'text-[#0C7C92]'}`}
                      />
                      <span>{h}</span>
                    </li>
                  ))}
                </ul>

                <a
                  href="#contact"
                  className={`mt-2 w-full py-2.5 rounded-xl text-center text-xs font-semibold transition-all ${
                    tier.featured ? 'bg-white text-[#07212B] hover:bg-[#EFF5F7]' : 'btn-petrol'
                  }`}
                >
                  Request Proposal
                </a>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}

export function FaqSection() {
  const [openIdx, setOpenIdx] = useState<number | null>(0);

  return (
    <section id="faq" className="relative z-10 py-20">
      <div className="max-w-4xl mx-auto px-5 md:px-8">
        <div className="aurora-divider mb-20" />
        <div className="text-center mb-12 space-y-3">
          <p className="text-xs font-mono uppercase tracking-[0.2em] aurora-text-cool mx-auto w-fit">
            Frequently Asked
          </p>
          <h2 className="text-3xl sm:text-5xl tracking-[-0.035em] font-bold text-[#0F172A]">
            Common <span className="aurora-text">Questions</span>
          </h2>
        </div>

        <div className="space-y-3">
          {FAQS.map((faq, idx) => {
            const isOpen = openIdx === idx;
            return (
              <div
                key={faq.q}
                className={`rounded-[20px] transition-all ${
                  isOpen
                    ? 'p-[1px] bg-gradient-to-r from-sky-400/55 via-emerald-400/50 to-amber-400/55'
                    : 'border border-slate-200 hover:border-sky-300/70'
                }`}
              >
                <div className="bg-white rounded-[19px] overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setOpenIdx(isOpen ? null : idx)}
                    aria-expanded={isOpen}
                    className="w-full px-6 py-5 flex items-center justify-between gap-4 text-left"
                  >
                    <span className="font-semibold text-sm sm:text-base text-slate-900">
                      {faq.q}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 shrink-0 text-sky-700 transition-transform duration-300 ${
                        isOpen ? 'rotate-180 text-amber-700' : ''
                      }`}
                    />
                  </button>
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.25 }}
                        className="overflow-hidden"
                      >
                        <p className="px-6 pb-5 text-sm leading-relaxed text-[#334155]">{faq.a}</p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
