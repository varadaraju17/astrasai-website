'use client';

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Check, ChevronDown } from 'lucide-react';
import { TECH_ECOSYSTEM, PROCESS_STEPS, PRICING_TIERS, FAQS } from '@/data/siteData';

export { WorkingContactForm } from '@/components/features/home/WorkingContactForm';

const STEP_GRADIENTS = [
  'from-cyan-500/20 to-blue-500/20 border-cyan-400/40 text-cyan-700',
  'from-blue-500/20 to-indigo-500/20 border-indigo-400/40 text-indigo-700',
  'from-indigo-500/20 to-violet-500/20 border-violet-400/40 text-violet-700',
  'from-violet-500/20 to-pink-500/20 border-pink-400/40 text-pink-700',
];

export function TechTrustBar() {
  return (
    <section className="relative z-10 border-y border-slate-900/[0.08] bg-gradient-to-r from-cyan-500/[0.03] via-indigo-500/[0.05] to-pink-500/[0.03]">
      <div className="max-w-7xl mx-auto px-5 md:px-8 py-6 flex flex-col lg:flex-row items-center justify-between gap-4">
        <span className="text-[11px] font-mono uppercase tracking-[0.2em] aurora-text-cool shrink-0">
          Powered By Modern AI Stack
        </span>
        <div className="flex flex-wrap items-center justify-center lg:justify-end gap-x-7 gap-y-2">
          {TECH_ECOSYSTEM.map((item) => (
            <span
              key={item}
              className="text-xs font-medium tracking-wide text-[#334155] hover:text-cyan-700 transition-colors"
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
            className="hidden lg:block absolute top-11 left-12 right-12 h-[1.5px] bg-gradient-to-r from-cyan-400/50 via-violet-400/50 to-pink-400/50"
          />
          {PROCESS_STEPS.map((item, idx) => (
            <motion.div
              key={item.step}
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.5, delay: idx * 0.08 }}
              className="relative p-6 border bg-[#F3F5FA]/90 backdrop-blur-md border-slate-900/[0.08] hover:border-slate-900/[0.14] rounded-[22px] flex flex-col gap-4 transition-colors shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]"
            >
              <div className="flex items-center justify-between">
                <span
                  className={`relative z-10 w-10 h-10 rounded-xl bg-gradient-to-br border flex items-center justify-center text-xs font-mono font-bold ${STEP_GRADIENTS[idx % STEP_GRADIENTS.length]}`}
                >
                  {item.step}
                </span>
                <span className="text-[11px] font-mono text-[#475569]">{item.duration}</span>
              </div>
              <h3 className="font-bold text-lg text-[#0F172A]">{item.title}</h3>
              <p className="text-xs sm:text-sm leading-relaxed text-[#475569]">{item.desc}</p>
            </motion.div>
          ))}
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
          {PRICING_TIERS.map((tier, idx) => (
            <motion.div
              key={tier.name}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.5, delay: idx * 0.07 }}
              className={`relative rounded-[22px] transition-transform duration-300 hover:-translate-y-1 flex ${
                tier.featured
                  ? 'p-[1.5px] bg-gradient-to-br from-cyan-400 via-indigo-500 to-pink-500 shadow-[0_24px_70px_rgba(99,102,241,0.3)]'
                  : 'border border-slate-900/[0.08] hover:border-slate-900/[0.14]'
              }`}
            >
              <div className="relative w-full p-6 rounded-[21px] bg-[#F3F5FA] flex flex-col gap-5">
                {tier.featured && (
                  <span className="absolute -top-3.5 left-6 px-3.5 py-1 rounded-full bg-gradient-to-r from-cyan-400 via-indigo-500 to-pink-500 text-white text-[10px] font-bold uppercase tracking-wider shadow-lg">
                    Most Popular
                  </span>
                )}

                <div className="space-y-1.5 pt-1">
                  <h3 className="font-bold text-base text-[#0F172A]">{tier.name}</h3>
                  <div
                    className={`text-2xl font-bold font-mono tracking-tight ${tier.featured ? 'aurora-text' : 'text-[#0F172A]'}`}
                  >
                    {tier.price}
                  </div>
                  <div className="text-[11px] font-mono text-cyan-700">
                    Timeline: {tier.timeline}
                  </div>
                </div>

                <p className="text-xs leading-relaxed text-[#475569]">{tier.desc}</p>

                <ul className="space-y-2.5 flex-1 pt-3 border-t border-slate-900/[0.08]">
                  {tier.highlights.map((h) => (
                    <li key={h} className="flex items-start gap-2 text-xs text-[#334155]">
                      <Check className="w-3.5 h-3.5 text-cyan-700 shrink-0 mt-0.5" />
                      <span>{h}</span>
                    </li>
                  ))}
                </ul>

                <a
                  href="#contact"
                  className={`mt-2 w-full py-2.5 rounded-xl text-center text-xs font-semibold transition-all ${
                    tier.featured
                      ? 'aurora-btn'
                      : 'border border-slate-900/[0.1] text-[#0F172A] hover:border-violet-400/55 hover:bg-slate-900/[0.03]'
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
                    ? 'p-[1px] bg-gradient-to-r from-cyan-400/55 via-indigo-400/55 to-pink-400/55'
                    : 'border border-slate-900/[0.08] hover:border-slate-900/[0.14]'
                }`}
              >
                <div className="bg-[#F3F5FA] rounded-[19px] overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setOpenIdx(isOpen ? null : idx)}
                    aria-expanded={isOpen}
                    className="w-full px-6 py-5 flex items-center justify-between gap-4 text-left"
                  >
                    <span className="font-semibold text-sm sm:text-base text-[#0F172A]">
                      {faq.q}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 shrink-0 text-cyan-700 transition-transform duration-300 ${
                        isOpen ? 'rotate-180 text-pink-700' : ''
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
