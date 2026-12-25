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
      className="mt-24 rounded-[28px] border border-[#3B82F6]/35 bg-[#F3F5FA] overflow-hidden shadow-[0_28px_90px_rgba(59,130,246,0.12)]"
    >
      <div className="grid lg:grid-cols-12">
        <div className="lg:col-span-8 p-7 sm:p-10 space-y-8 border-b lg:border-b-0 lg:border-r border-slate-900/[0.08]">
          <div>
            <p className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-[0.2em] text-[#2563EB] mb-2">
              <Calculator className="w-3.5 h-3.5" />
              Instant Estimator
            </p>
            <h2
              id="estimator-heading"
              className="text-2xl sm:text-4xl font-bold text-[#0F172A] tracking-[-0.03em]"
            >
              Project Cost Estimator
            </h2>
            <p className="text-sm text-[#475569] mt-2 max-w-xl">
              Pick a service, scope tier, and optional add-ons to estimate your budget in {currency}{' '}
              before booking a call.
            </p>
          </div>

          <div className="space-y-3">
            <div className="text-[11px] font-mono uppercase tracking-[0.16em] text-[#475569]">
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
                        : 'bg-white border-slate-900/[0.08] text-[#334155] hover:border-[#3B82F6]/45'
                    }`}
                  >
                    {ESTIMATOR_SERVICES[key].label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-3">
            <div className="text-[11px] font-mono uppercase tracking-[0.16em] text-[#475569]">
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
                        ? 'bg-[#F3F5FA] border-[#3B82F6]/60 text-[#0F172A]'
                        : 'bg-white border-slate-900/[0.08] text-[#334155] hover:border-slate-900/[0.14]'
                    }`}
                  >
                    <div className="text-sm font-semibold mb-1">{tier.label}</div>
                    <div className="text-xs text-[#475569] mb-2.5">{tier.desc}</div>
                    <div className="text-xs font-mono text-[#2563EB]">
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
              <div className="text-[11px] font-mono uppercase tracking-[0.16em] text-[#475569]">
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
                          ? 'bg-[#3B82F6]/15 border-[#3B82F6]/50 text-[#0F172A]'
                          : 'bg-white border-slate-900/[0.08] text-[#334155] hover:border-slate-900/[0.14]'
                      }`}
                    >
                      <span className="inline-flex items-center gap-2 text-xs font-medium">
                        <span
                          className={`w-4 h-4 rounded-md border flex items-center justify-center shrink-0 ${
                            checked
                              ? 'bg-gradient-to-r from-blue-600 via-indigo-500 to-violet-500 border-indigo-400 text-white'
                              : 'border-slate-900/[0.14]'
                          }`}
                        >
                          {checked && <Check className="w-3 h-3 stroke-[3]" />}
                        </span>
                        {addon.label}
                      </span>
                      <span className="text-[11px] font-mono text-[#4F46E5] shrink-0">
                        +{formatCurrencyAmount(addon.priceInr, currency)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div className="lg:col-span-4 p-7 sm:p-10 bg-[#F3F5FA] flex flex-col justify-between gap-8">
          <div className="space-y-6">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#3B82F6]/15 border border-[#3B82F6]/30 text-[#4F46E5] text-[11px] font-mono">
              <Sparkles className="w-3 h-3" /> Estimated Investment
            </div>

            <div>
              <div className="text-3xl sm:text-4xl font-bold text-[#0F172A] tracking-tight leading-tight">
                {formatCurrencyAmount(estimate.lowInr, currency)}
                <span className="text-[#2563EB]"> – </span>
                {formatCurrencyAmount(estimate.highInr, currency)}
                <span className="text-base font-medium text-[#475569]">{suffix}</span>
              </div>
              <div className="text-xs font-mono text-[#475569] mt-2">
                ≈ {formatCurrencyAmount(estimate.lowInr, otherCurrency)} –{' '}
                {formatCurrencyAmount(estimate.highInr, otherCurrency)}
                {suffix} {otherCurrency}
              </div>
            </div>

            <div className="space-y-2.5 pt-5 border-t border-slate-900/[0.08] text-xs">
              <div className="flex justify-between gap-3">
                <span className="text-[#475569]">Service</span>
                <span className="text-[#0F172A] font-medium text-right">
                  {currentService.label}
                </span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-[#475569]">Scope</span>
                <span className="text-[#0F172A] font-medium text-right">{currentTier.label}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-[#475569]">Est. Timeline</span>
                <span className="text-[#2563EB] font-mono text-right">{currentTier.timeline}</span>
              </div>
              {!isMonthly && (
                <div className="flex justify-between gap-3">
                  <span className="text-[#475569]">Add-ons ({estimate.addonLabels.length})</span>
                  <span className="text-[#0F172A] font-mono text-right">
                    {formatCurrencyAmount(estimate.addonsTotal, currency)}
                  </span>
                </div>
              )}
            </div>

            <p className="text-[11px] text-[#475569] leading-relaxed">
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
              className="w-full py-3.5 px-5 rounded-xl border border-slate-900/[0.1] bg-white hover:border-[#60A5FA]/50 text-[#0F172A] font-medium text-sm inline-flex items-center justify-center gap-2 transition-colors"
            >
              Book Free Scoping Call <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
