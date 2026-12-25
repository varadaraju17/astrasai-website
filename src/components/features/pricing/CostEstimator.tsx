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
      className="mt-24 rounded-[28px] border border-[#3B82F6]/35 bg-[#0B101C] overflow-hidden shadow-[0_28px_90px_rgba(59,130,246,0.12)]"
    >
      <div className="grid lg:grid-cols-12">
        <div className="lg:col-span-8 p-7 sm:p-10 space-y-8 border-b lg:border-b-0 lg:border-r border-white/[0.08]">
          <div>
            <p className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-[0.2em] text-[#60A5FA] mb-2">
              <Calculator className="w-3.5 h-3.5" />
              Instant Estimator
            </p>
            <h2
              id="estimator-heading"
              className="text-2xl sm:text-4xl font-bold text-[#F5F7FB] tracking-[-0.03em]"
            >
              Project Cost Estimator
            </h2>
            <p className="text-sm text-[#94A3B8] mt-2 max-w-xl">
              Pick a service, scope tier, and optional add-ons to estimate your budget in {currency}{' '}
              before booking a call.
            </p>
          </div>

          <div className="space-y-3">
            <div className="text-[11px] font-mono uppercase tracking-[0.16em] text-[#94A3B8]">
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
                        ? 'bg-gradient-to-r from-blue-600 via-indigo-500 to-violet-500 border-indigo-400/60 text-white shadow-[0_8px_22px_rgba(99,102,241,0.3)]'
                        : 'bg-[#05070E] border-white/[0.08] text-[#CBD5E1] hover:border-[#3B82F6]/45'
                    }`}
                  >
                    {ESTIMATOR_SERVICES[key].label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-3">
            <div className="text-[11px] font-mono uppercase tracking-[0.16em] text-[#94A3B8]">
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
                        ? 'bg-[#121A30] border-[#3B82F6]/60 text-[#F5F7FB]'
                        : 'bg-[#05070E] border-white/[0.08] text-[#CBD5E1] hover:border-white/20'
                    }`}
                  >
                    <div className="text-sm font-semibold mb-1">{tier.label}</div>
                    <div className="text-xs text-[#94A3B8] mb-2.5">{tier.desc}</div>
                    <div className="text-xs font-mono text-[#60A5FA]">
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
              <div className="text-[11px] font-mono uppercase tracking-[0.16em] text-[#94A3B8]">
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
                          ? 'bg-[#3B82F6]/15 border-[#3B82F6]/50 text-[#F5F7FB]'
                          : 'bg-[#05070E] border-white/[0.08] text-[#CBD5E1] hover:border-white/20'
                      }`}
                    >
                      <span className="inline-flex items-center gap-2 text-xs font-medium">
                        <span
                          className={`w-4 h-4 rounded-md border flex items-center justify-center shrink-0 ${
                            checked
                              ? 'bg-gradient-to-r from-blue-600 via-indigo-500 to-violet-500 border-indigo-400 text-white'
                              : 'border-white/20'
                          }`}
                        >
                          {checked && <Check className="w-3 h-3 stroke-[3]" />}
                        </span>
                        {addon.label}
                      </span>
                      <span className="text-[11px] font-mono text-[#93C5FD] shrink-0">
                        +{formatCurrencyAmount(addon.priceInr, currency)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div className="lg:col-span-4 p-7 sm:p-10 bg-[#0D1426] flex flex-col justify-between gap-8">
          <div className="space-y-6">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#3B82F6]/15 border border-[#3B82F6]/30 text-[#93C5FD] text-[11px] font-mono">
              <Sparkles className="w-3 h-3" /> Estimated Investment
            </div>

            <div>
              <div className="text-3xl sm:text-4xl font-bold text-[#F5F7FB] tracking-tight leading-tight">
                {formatCurrencyAmount(estimate.lowInr, currency)}
                <span className="text-[#60A5FA]"> – </span>
                {formatCurrencyAmount(estimate.highInr, currency)}
                <span className="text-base font-medium text-[#94A3B8]">{suffix}</span>
              </div>
              <div className="text-xs font-mono text-[#94A3B8] mt-2">
                ≈ {formatCurrencyAmount(estimate.lowInr, otherCurrency)} –{' '}
                {formatCurrencyAmount(estimate.highInr, otherCurrency)}
                {suffix} {otherCurrency}
              </div>
            </div>

            <div className="space-y-2.5 pt-5 border-t border-white/[0.08] text-xs">
              <div className="flex justify-between gap-3">
                <span className="text-[#94A3B8]">Service</span>
                <span className="text-[#F5F7FB] font-medium text-right">
                  {currentService.label}
                </span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-[#94A3B8]">Scope</span>
                <span className="text-[#F5F7FB] font-medium text-right">{currentTier.label}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-[#94A3B8]">Est. Timeline</span>
                <span className="text-[#60A5FA] font-mono text-right">{currentTier.timeline}</span>
              </div>
              {!isMonthly && (
                <div className="flex justify-between gap-3">
                  <span className="text-[#94A3B8]">Add-ons ({estimate.addonLabels.length})</span>
                  <span className="text-[#F5F7FB] font-mono text-right">
                    {formatCurrencyAmount(estimate.addonsTotal, currency)}
                  </span>
                </div>
              )}
            </div>

            <p className="text-[11px] text-[#94A3B8] leading-relaxed">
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
              className="w-full py-3.5 px-5 rounded-xl border border-white/[0.14] bg-[#05070E] hover:border-[#60A5FA]/50 text-[#F5F7FB] font-medium text-sm inline-flex items-center justify-center gap-2 transition-colors"
            >
              Book Free Scoping Call <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
