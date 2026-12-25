'use client';

import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Globe } from 'lucide-react';
import type { Currency } from '@/types';
import { INR_PER_USD } from '@/data/pricingData';
import PricingGrid from '@/components/features/pricing/PricingGrid';
import CostEstimator from '@/components/features/pricing/CostEstimator';

export default function PricingClient() {
  const [currency, setCurrency] = useState<Currency>('INR');

  return (
    <>
      <div className="flex flex-col items-center gap-3 mb-16">
        <div
          role="group"
          aria-label="Select pricing currency"
          className="inline-flex items-center p-1 rounded-full border border-slate-900/[0.1] bg-[#F3F5FA]"
        >
          {(['INR', 'USD'] as const).map((code) => {
            const active = currency === code;
            return (
              <button
                key={code}
                type="button"
                aria-pressed={active}
                onClick={() => setCurrency(code)}
                className={`relative px-5 py-2 rounded-full text-xs font-semibold transition-colors ${
                  active ? 'text-[#0F172A]' : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="pricing-currency-pill"
                    className="absolute inset-0 rounded-full bg-gradient-to-r from-blue-600 via-indigo-500 to-violet-500 shadow-[0_0_20px_rgba(99,102,241,0.45)]"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  />
                )}
                <span className="relative z-10 inline-flex items-center gap-1.5">
                  {code === 'INR' ? '₹ INR (India)' : '$ USD (Global)'}
                </span>
              </button>
            );
          })}
        </div>
        <p className="inline-flex items-center gap-1.5 text-[11px] font-mono text-[#475569]">
          <Globe className="w-3.5 h-3.5 text-[#2563EB]" />
          International rates converted at 1 USD ≈ ₹{INR_PER_USD.toFixed(2)} INR (approx. Dec 2026)
        </p>
      </div>

      <PricingGrid currency={currency} />
      <CostEstimator currency={currency} />
    </>
  );
}
