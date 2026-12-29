'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Calculator, Check, MessageCircle, Sparkles } from 'lucide-react';
import type { Currency } from '@/types';
import {
  ESTIMATOR_ADDONS,
  ESTIMATOR_SERVICES,
  formatCurrencyAmount,
  type EstimatorServiceKey,
} from '@/data/pricingData';

interface CostEstimatorProps {
  currency: Currency;
}

export default function CostEstimator({ currency }: CostEstimatorProps) {
  const [serviceKey, setServiceKey] = useState<EstimatorServiceKey>('website');
  const [tierIndex, setTierIndex] = useState(1);
  const [selectedAddons, setSelectedAddons] = useState<string[]>(['seo']);

  const currentService = ESTIMATOR_SERVICES[serviceKey];
  const currentTier = currentService.tiers[tierIndex] ?? currentService.tiers[0];
  const isMonthly = currentService.billing === 'monthly';
  const otherCurrency: Currency = currency === 'INR' ? 'USD' : 'INR';
  const suffix = isMonthly ? '/mo' : '';

  const estimate = useMemo(() => {
    const addonsTotal = isMonthly
      ? 0
      : ESTIMATOR_ADDONS.filter((a) => selectedAddons.includes(a.id)).reduce(
          (sum, a) => sum + a.priceInr,
          0
        );
    const lowInr = currentTier.baseInr + addonsTotal;
    const highInr = Math.round((lowInr * 1.2) / 1000) * 1000;
    const addonLabels = isMonthly
      ? []
      : ESTIMATOR_ADDONS.filter((a) => selectedAddons.includes(a.id)).map((a) => a.label);
    return { lowInr, highInr, addonsTotal, addonLabels };
  }, [currentTier.baseInr, isMonthly, selectedAddons]);

  const toggleAddon = (id: string) => {
    setSelectedAddons((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const whatsappText = encodeURIComponent(
    `Hi Astras AI! I used your Project Cost Estimator:\n` +
      `• Service: ${currentService.label}\n` +
      `• Scope: ${currentTier.label}\n` +
      (estimate.addonLabels.length ? `• Add-ons: ${estimate.addonLabels.join(', ')}\n` : '') +
      `• Estimated Range: ${formatCurrencyAmount(estimate.lowInr, currency)}–${formatCurrencyAmount(estimate.highInr, currency)}${suffix} (${formatCurrencyAmount(estimate.lowInr, otherCurrency)}–${formatCurrencyAmount(estimate.highInr, otherCurrency)}${suffix})\n` +
      `Could we discuss a custom proposal?`
  );

  return (
    <section
      id="estimator"
      aria-labelledby="estimator-heading"
      className="mt-24 rounded-3xl porcelain-sky overflow-hidden"
    >
      <div className="grid lg:grid-cols-12">
        <div className="lg:col-span-8 p-7 sm:p-10 space-y-8 border-b lg:border-b-0 lg:border-r border-slate-200/70">
          <div>
            <p className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-[0.2em] text-[#0C7C92] mb-2">
              <Calculator className="w-3.5 h-3.5" />
              Instant Estimator
            </p>
            <h2
              id="estimator-heading"
              className="text-2xl sm:text-4xl font-bold text-[#07212B] tracking-[-0.03em]"
            >
              Project Cost Estimator
            </h2>
            <p className="text-sm text-slate-600 mt-2 max-w-xl">
              Pick a service, scope tier, and optional add-ons to estimate your budget in {currency}{' '}
              before booking a call.
            </p>
          </div>

          <div className="space-y-3">
            <div className="text-[11px] font-mono uppercase tracking-[0.16em] text-slate-500">
              1. Choose Service
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {(Object.keys(ESTIMATOR_SERVICES) as EstimatorServiceKey[]).map((key) => {
                const active = serviceKey === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      setServiceKey(key);
                      setTierIndex(1);
                    }}
                    className={`px-3.5 py-2.5 rounded-xl text-xs font-semibold border transition-all text-center ${
                      active
                        ? 'bg-[#07212B] border-[#07212B] text-white dark:bg-[#22D3EE] dark:border-[#22D3EE] dark:text-[#06161D] shadow-sm'
                        : 'bg-white/90 border-slate-200/90 text-slate-700 hover:border-sky-300 dark:bg-[#0B232E] dark:border-white/10 dark:text-[#B4CED7] dark:hover:border-[#22D3EE]/35'
                    }`}
                  >
                    {ESTIMATOR_SERVICES[key].label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-3">
            <div className="text-[11px] font-mono uppercase tracking-[0.16em] text-slate-500">
              2. Select Scope
            </div>
            <div className="grid sm:grid-cols-3 gap-3">
              {currentService.tiers.map((tier, idx) => {
                const active = tierIndex === idx;
                return (
                  <button
                    key={tier.id}
                    type="button"
                    onClick={() => setTierIndex(idx)}
                    className={`p-4 rounded-xl border text-left transition-all ${
                      active
                        ? 'bg-sky-50/90 border-sky-300 text-slate-900 dark:bg-[#22D3EE]/15 dark:border-[#22D3EE]/50 dark:text-[#ECF6F9] shadow-sm'
                        : 'bg-white/90 border-slate-200/90 text-slate-700 hover:border-slate-300 dark:bg-[#0B232E] dark:border-white/10 dark:text-[#B4CED7] dark:hover:border-[#22D3EE]/35'
                    }`}
                  >
                    <div className="text-sm font-semibold mb-1">{tier.label}</div>
                    <div className="text-xs text-slate-500 dark:text-[#9CBCC7] mb-2.5">
                      {tier.desc}
                    </div>
                    <div className="text-xs font-mono font-semibold text-sky-700 dark:text-[#67E8F9]">
                      {formatCurrencyAmount(tier.baseInr, currency)}
                      {suffix} · {tier.timeline}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {!isMonthly && (
            <div className="space-y-3">
              <div className="text-[11px] font-mono uppercase tracking-[0.16em] text-slate-500">
                3. Optional Add-Ons
              </div>
              <div className="grid sm:grid-cols-2 gap-2.5">
                {ESTIMATOR_ADDONS.map((addon) => {
                  const checked = selectedAddons.includes(addon.id);
                  return (
                    <button
                      key={addon.id}
                      type="button"
                      aria-pressed={checked}
                      onClick={() => toggleAddon(addon.id)}
                      className={`px-4 py-3 rounded-xl border flex items-center justify-between gap-3 text-left transition-all ${
                        checked
                          ? 'bg-emerald-50/90 border-emerald-300 text-slate-900 dark:bg-emerald-500/15 dark:border-emerald-400/45 dark:text-[#ECF6F9]'
                          : 'bg-white/90 border-slate-200/90 text-slate-700 hover:border-slate-300 dark:bg-[#0B232E] dark:border-white/10 dark:text-[#B4CED7] dark:hover:border-[#22D3EE]/35'
                      }`}
                    >
                      <span className="inline-flex items-center gap-2 text-xs font-medium">
                        <span
                          className={`w-4 h-4 rounded-md border flex items-center justify-center shrink-0 ${
                            checked
                              ? 'bg-emerald-600 border-emerald-600 text-white dark:bg-emerald-500 dark:border-emerald-400'
                              : 'border-slate-300 dark:border-white/25'
                          }`}
                        >
                          {checked && <Check className="w-3 h-3 stroke-[3]" />}
                        </span>
                        {addon.label}
                      </span>
                      <span className="text-[11px] font-mono font-semibold text-emerald-700 dark:text-emerald-300 shrink-0">
                        +{formatCurrencyAmount(addon.priceInr, currency)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div className="lg:col-span-4 p-7 sm:p-10 bg-white/60 flex flex-col justify-between gap-8">
          <div className="space-y-6">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-100/90 border border-amber-200/80 text-amber-800 dark:bg-amber-500/15 dark:border-amber-400/35 dark:text-amber-200 text-[11px] font-mono font-semibold">
              <Sparkles className="w-3 h-3" /> Estimated Investment
            </div>

            <div>
              <div className="text-3xl sm:text-4xl font-bold text-[#07212B] tracking-tight leading-tight">
                {formatCurrencyAmount(estimate.lowInr, currency)}
                <span className="text-[#0C7C92]"> – </span>
                {formatCurrencyAmount(estimate.highInr, currency)}
                <span className="text-base font-medium text-slate-500">{suffix}</span>
              </div>
              <div className="text-xs font-mono text-slate-500 mt-2">
                ≈ {formatCurrencyAmount(estimate.lowInr, otherCurrency)} –{' '}
                {formatCurrencyAmount(estimate.highInr, otherCurrency)}
                {suffix} {otherCurrency}
              </div>
            </div>

            <div className="space-y-2.5 pt-5 border-t border-slate-200/70 text-xs">
              <div className="flex justify-between gap-3">
                <span className="text-slate-500">Service</span>
                <span className="text-slate-900 font-medium text-right">
                  {currentService.label}
                </span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-slate-500">Scope</span>
                <span className="text-slate-900 font-medium text-right">{currentTier.label}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-slate-500">Est. Timeline</span>
                <span className="text-sky-700 font-mono font-semibold text-right">
                  {currentTier.timeline}
                </span>
              </div>
              {!isMonthly && (
                <div className="flex justify-between gap-3">
                  <span className="text-slate-500">Add-ons ({estimate.addonLabels.length})</span>
                  <span className="text-slate-900 font-mono text-right">
                    {formatCurrencyAmount(estimate.addonsTotal, currency)}
                  </span>
                </div>
              )}
            </div>

            <p className="text-[11px] text-slate-500 leading-relaxed">
              Non-binding ballpark estimate (50% advance, 50% on delivery). Final quote confirmed
              after a free 30-minute scoping call.
            </p>
          </div>

          <div className="space-y-3">
            <a
              href={`https://wa.me/918197489255?text=${whatsappText}`}
              target="_blank"
              rel="noopener noreferrer"
              className="aurora-btn w-full py-3.5 px-5 rounded-xl font-semibold text-sm inline-flex items-center justify-center gap-2"
            >
              <MessageCircle className="w-4 h-4" />
              Send Estimate on WhatsApp
            </a>
            <Link
              href="/contact"
              className="w-full py-3.5 px-5 rounded-xl border border-slate-200/90 bg-white hover:border-sky-300 text-slate-800 font-medium text-sm inline-flex items-center justify-center gap-2 transition-colors shadow-sm"
            >
              Book Free Scoping Call <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
