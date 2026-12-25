'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowRight, Check } from 'lucide-react';
import type { Currency } from '@/types';
import { PRICING_SECTIONS, formatCurrencyAmount } from '@/data/pricingData';

interface PricingGridProps {
  currency: Currency;
}

export default function PricingGrid({ currency }: PricingGridProps) {
  const otherCurrency: Currency = currency === 'INR' ? 'USD' : 'INR';

  return (
    <div className="space-y-24">
      {PRICING_SECTIONS.map((section, sectionIdx) => (
        <div key={section.category} className="pt-14">
          <div className="aurora-divider mb-14" />
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
            <div>
              <p className="text-xs font-mono uppercase tracking-[0.2em] aurora-text-cool mb-2 w-fit">
                0{sectionIdx + 1} · Category
              </p>
              <h2 className="text-2xl sm:text-4xl font-bold text-[#F8FAFC] tracking-[-0.03em]">
                {section.category}
              </h2>
            </div>
            <Link
              href={section.href}
              className="text-xs font-semibold text-[#93C5FD] hover:text-white inline-flex items-center gap-1 transition-colors"
            >
              Explore Details <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5 items-stretch">
            {section.plans.map((plan) => (
              <div
                key={plan.name}
                className={`relative rounded-[24px] flex transition-all duration-300 hover:-translate-y-1 ${
                  plan.highlight
                    ? 'p-[1.5px] bg-gradient-to-br from-cyan-400 via-indigo-500 to-pink-500 shadow-[0_24px_70px_rgba(99,102,241,0.3)]'
                    : 'border border-white/[0.09] hover:border-white/[0.2]'
                }`}
              >
                <div className="relative w-full rounded-[22.5px] bg-[#0B101C] flex flex-col p-7 sm:p-8">
                  {plan.highlight && (
                    <span className="absolute -top-3.5 left-7 px-3.5 py-1 rounded-full bg-gradient-to-r from-cyan-400 via-indigo-500 to-pink-500 text-white text-[10px] font-bold uppercase tracking-wider shadow-md">
                      Most Popular
                    </span>
                  )}

                  <div className="mb-6 pt-1">
                    <h3 className="text-xl font-bold text-[#F8FAFC] mb-1.5">{plan.name}</h3>
                    <p className="text-[#94A3B8] text-xs sm:text-sm leading-relaxed mb-5">
                      {plan.description}
                    </p>
                    <div
                      className={`text-3xl sm:text-4xl font-bold font-mono tracking-tight ${plan.highlight ? 'aurora-text' : 'text-[#F8FAFC]'}`}
                    >
                      {formatCurrencyAmount(plan.priceInr, currency)}
                      {plan.suffix || ''}
                    </div>
                    <div className="text-[11px] font-mono text-[#94A3B8] mt-1">
                      ≈ {formatCurrencyAmount(plan.priceInr, otherCurrency)}
                      {plan.suffix || ''} {otherCurrency}
                    </div>
                    <div className="text-cyan-300 text-xs font-mono mt-2">
                      Timeline: {plan.timeline}
                    </div>
                  </div>

                  <ul className="space-y-3 mb-8 flex-grow pt-5 border-t border-white/[0.08]">
                    {plan.features.map((f) => (
                      <li
                        key={f}
                        className="flex items-start gap-2.5 text-[#CBD5E1] text-xs sm:text-sm"
                      >
                        <Check className="w-4 h-4 text-cyan-300 shrink-0 mt-0.5" />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>

                  <Link
                    href="/contact"
                    className={`w-full py-3 rounded-xl font-semibold text-center text-sm transition-all ${
                      plan.highlight
                        ? 'aurora-btn'
                        : 'border border-white/[0.14] bg-[#05070E] hover:border-violet-400/55 text-[#F5F7FB]'
                    }`}
                  >
                    Get Started
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
