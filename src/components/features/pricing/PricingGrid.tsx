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
              <p className="text-xs font-mono uppercase tracking-[0.2em] text-[#0C7C92] mb-2 w-fit">
                0{sectionIdx + 1} · Category
              </p>
              <h2 className="text-2xl sm:text-4xl font-bold text-[#07212B] tracking-[-0.03em]">
                {section.category}
              </h2>
            </div>
            <Link
              href={section.href}
              className="text-xs font-semibold text-sky-700 hover:text-slate-900 inline-flex items-center gap-1 transition-colors"
            >
              Explore Details <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5 items-stretch">
            {section.plans.map((plan, pIdx) => {
              const nonHighlightVariant =
                pIdx % 3 === 0
                  ? 'porcelain-sky'
                  : pIdx % 3 === 1
                    ? 'porcelain-mint'
                    : 'porcelain-amber';
              const accentText =
                pIdx % 3 === 0
                  ? 'text-sky-700'
                  : pIdx % 3 === 1
                    ? 'text-emerald-700'
                    : 'text-amber-700';
              return (
                <div
                  key={plan.name}
                  className={`relative rounded-2xl flex flex-col overflow-hidden transition-all duration-300 hover:-translate-y-1 ${
                    plan.highlight
                      ? 'petrol-panel text-white shadow-[0_24px_60px_-24px_rgba(7,33,43,0.45)]'
                      : nonHighlightVariant
                  }`}
                >
                  <div className="relative w-full flex flex-col flex-1 p-7 sm:p-8">
                    {plan.highlight && (
                      <span className="inline-flex w-fit mb-3 px-3 py-1 rounded-full bg-[#E3A148] text-[#07212B] text-[10px] font-bold uppercase tracking-wider shadow-sm">
                        Most Popular
                      </span>
                    )}

                    <div className="mb-6">
                      <h3
                        className={`text-xl font-bold mb-1.5 ${plan.highlight ? 'text-white' : 'text-slate-900'}`}
                      >
                        {plan.name}
                      </h3>
                      <p
                        className={`text-xs sm:text-sm leading-relaxed mb-5 ${plan.highlight ? 'text-[#BDD6DF]' : 'text-slate-600'}`}
                      >
                        {plan.description}
                      </p>
                      <div
                        className={`text-3xl sm:text-4xl font-bold font-mono tracking-tight ${plan.highlight ? 'text-[#6DE4F2]' : 'text-[#07212B]'}`}
                      >
                        {formatCurrencyAmount(plan.priceInr, currency)}
                        {plan.suffix || ''}
                      </div>
                      <div
                        className={`text-[11px] font-mono mt-1 ${plan.highlight ? 'text-[#9CC6D1]' : 'text-slate-500'}`}
                      >
                        ≈ {formatCurrencyAmount(plan.priceInr, otherCurrency)}
                        {plan.suffix || ''} {otherCurrency}
                      </div>
                      <div
                        className={`text-xs font-mono font-semibold mt-2 ${plan.highlight ? 'text-[#E3A148]' : accentText}`}
                      >
                        Timeline: {plan.timeline}
                      </div>
                    </div>

                    <ul
                      className={`space-y-3 mb-8 flex-grow pt-5 border-t ${plan.highlight ? 'border-white/15' : 'border-slate-200/70'}`}
                    >
                      {plan.features.map((f) => (
                        <li
                          key={f}
                          className={`flex items-start gap-2.5 text-xs sm:text-sm ${plan.highlight ? 'text-[#E3F2F6]' : 'text-slate-700'}`}
                        >
                          <Check
                            className={`w-4 h-4 shrink-0 mt-0.5 ${plan.highlight ? 'text-[#6DE4F2]' : accentText}`}
                          />
                          <span>{f}</span>
                        </li>
                      ))}
                    </ul>

                    <Link
                      href="/contact"
                      className={`w-full py-3 rounded-xl font-semibold text-center text-sm transition-all ${
                        plan.highlight ? 'bg-white text-[#07212B] hover:bg-[#EFF5F7]' : 'btn-petrol'
                      }`}
                    >
                      Get Started
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
