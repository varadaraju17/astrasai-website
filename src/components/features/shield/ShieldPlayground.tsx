'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { Check, Copy, Eye, FileUp, Lock, ShieldAlert, ShieldCheck, Trash2 } from 'lucide-react';
import ShieldFileRedactorPanel from '@/components/features/shield/ShieldFileRedactorPanel';
import { SHIELD_DETECTOR_VERSION, createShield, type ShieldProfile } from '@/lib/shield';

const SAMPLES: Array<{ label: string; text: string }> = [
  {
    label: 'English Mixed',
    text: 'Customer Aadhaar 2341 2341 2341, PAN ABCDE1234F, UPI demo@okaxis, Email support@example.invalid, Phone +91 9876543210.',
  },
  {
    label: 'Kannada + Hinglish',
    text: 'ಆಧಾರ್: ೨೩೪೧ ೨೩೪೧ ೨೩೪೧\nMera UPI ID rahul.demo@ybl aur email rahul@example.invalid hai.',
  },
  {
    label: 'Hindi + OTP',
    text: 'मेरा आधार नंबर २३४१ २३४१ २३४१ है, बैंक खाता 12345678901234, ओटीपी 482910',
  },
  {
    label: 'GSTIN & Secrets',
    text: 'Order #20261231001 · GSTIN 29ABCDE1234F1Z5 · API key sk-1234567890abcdefghij123456',
  },
];

type OutputMode = 'typed' | 'mask' | 'legacy';

export default function ShieldPlayground() {
  const [activeTab, setActiveTab] = useState<'text' | 'file'>('text');
  const [input, setInput] = useState(SAMPLES[0].text);
  const [profile, setProfile] = useState<ShieldProfile>('india-strict');
  const [outputMode, setOutputMode] = useState<OutputMode>('typed');
  const [blockSecrets, setBlockSecrets] = useState(false);
  const [copied, setCopied] = useState(false);

  const result = useMemo(() => {
    const capped = input.slice(0, 10_000);
    const shield = createShield({ profile });
    if (outputMode === 'mask') {
      const detections = shield.detect(capped);
      const masked = shield.mask(capped);
      return {
        status: detections.length > 0 ? ('protected' as const) : ('unchanged' as const),
        output: masked.maskedText,
        categories: masked.categories,
        totalSpans: detections.length,
        warnings: [] as string[],
      };
    }
    const redacted = shield.redact({
      text: capped,
      blockHighRiskSecrets: blockSecrets,
      mode: outputMode,
    });
    return {
      status: redacted.status,
      output: redacted.protectedText ?? '',
      categories: redacted.categories,
      totalSpans: redacted.detections.length,
      warnings: redacted.warnings,
    };
  }, [input, profile, outputMode, blockSecrets]);

  const categoryEntries = Object.entries(result.categories).sort((a, b) => b[1] - a[1]);

  const handleCopy = async () => {
    if (!result.output) return;
    try {
      await navigator.clipboard.writeText(result.output);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard blocked
    }
  };

  return (
    <div className="space-y-4">
      {/* Synthetic-only Local Execution Notice + Mode Switcher */}
      <div className="p-3.5 rounded-2xl border border-emerald-200 bg-emerald-50/90 text-emerald-900 dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:text-emerald-200 text-xs flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-2 font-medium">
          <Lock className="w-3.5 h-3.5 shrink-0" />
          100% browser-local execution (v{SHIELD_DETECTOR_VERSION}) — zero network calls, zero LLM
          tokens, nothing stored.
        </span>
        <Link
          href="/tools/dpdp-readiness"
          className="text-[11px] font-semibold underline underline-offset-2 hover:opacity-80"
        >
          DPDP Readiness Check →
        </Link>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div
          role="tablist"
          aria-label="Shield Tool Mode"
          className="inline-flex rounded-xl border border-slate-200 bg-white p-0.5 dark:border-white/10 dark:bg-[#0B232E]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'text'}
            onClick={() => setActiveTab('text')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              activeTab === 'text'
                ? 'bg-[#07212B] text-white dark:bg-[#22D3EE] dark:text-[#06161D]'
                : 'text-slate-600 dark:text-[#9CBCC7]'
            }`}
          >
            Text Playground
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'file'}
            onClick={() => setActiveTab('file')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
              activeTab === 'file'
                ? 'bg-[#07212B] text-white dark:bg-[#22D3EE] dark:text-[#06161D]'
                : 'text-slate-600 dark:text-[#9CBCC7]'
            }`}
          >
            <FileUp className="w-3.5 h-3.5" />
            File Redactor
          </button>
        </div>
        <span className="text-[11px] font-mono text-slate-500 dark:text-[#8FB0BC]">
          Use synthetic data only
        </span>
      </div>

      {activeTab === 'file' ? (
        <ShieldFileRedactorPanel
          profile={profile}
          mode={outputMode === 'legacy' ? 'legacy' : 'typed'}
          blockSecrets={blockSecrets}
        />
      ) : (
        <>
          {/* Controls Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 p-3 rounded-2xl border border-slate-200 bg-white dark:border-white/10 dark:bg-[#0B232E]">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] font-mono uppercase tracking-[0.1em] text-slate-500 dark:text-[#8FB0BC] mr-1">
                Samples:
              </span>
              {SAMPLES.map((s) => (
                <button
                  key={s.label}
                  type="button"
                  onClick={() => setInput(s.text)}
                  className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:border-cyan-400/60 text-[11px] font-medium text-slate-700 dark:border-white/10 dark:bg-[#0F2D3A] dark:text-[#CBE0E7] dark:hover:border-[#22D3EE]/50 transition-colors"
                >
                  {s.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                id="shield-profile"
                name="shield-profile"
                aria-label="Detection profile"
                value={profile}
                onChange={(e) => setProfile(e.target.value as ShieldProfile)}
                className="ent-input px-2.5 py-1 rounded-lg text-[11px] font-semibold"
              >
                <option value="india-strict">India Strict</option>
                <option value="legacy-compat">Legacy Compat</option>
              </select>

              <div
                role="group"
                aria-label="Output mode"
                className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-0.5 dark:border-white/10 dark:bg-[#081E27]"
              >
                {(
                  [
                    { id: 'typed', label: 'Redact' },
                    { id: 'mask', label: 'Mask' },
                    { id: 'legacy', label: 'Legacy' },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setOutputMode(m.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                      outputMode === m.id
                        ? 'bg-[#07212B] text-white dark:bg-[#22D3EE] dark:text-[#06161D]'
                        : 'text-slate-600 dark:text-[#9CBCC7]'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-700 dark:text-[#CBE0E7] cursor-pointer">
                <input
                  type="checkbox"
                  checked={blockSecrets}
                  onChange={(e) => setBlockSecrets(e.target.checked)}
                  className="rounded border-slate-300 text-cyan-600"
                />
                Block secrets
              </label>
            </div>
          </div>

          {/* Input / Output Split */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <section className="rounded-2xl border border-slate-200 bg-white dark:border-white/10 dark:bg-[#0B232E] p-4 flex flex-col space-y-2.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="shield-input"
                  className="text-xs font-bold uppercase tracking-[0.1em] text-slate-700 dark:text-[#CBE0E7]"
                >
                  Raw Input (Local Only)
                </label>
                <button
                  type="button"
                  onClick={() => setInput('')}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-rose-700 dark:text-[#9CBCC7] dark:hover:text-rose-300"
                >
                  <Trash2 className="w-3 h-3" />
                  Clear
                </button>
              </div>
              <textarea
                id="shield-input"
                name="shield-input"
                rows={8}
                maxLength={10_000}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Paste synthetic text with Aadhaar, PAN, GSTIN, UPI, phone, email, OTP, or API keys..."
                className="ent-input w-full flex-1 px-3.5 py-3 rounded-xl text-sm font-mono leading-relaxed resize-y"
              />
              <div className="flex items-center justify-between text-[10px] font-mono text-slate-500 dark:text-[#8FB0BC]">
                <span>{input.length.toLocaleString()} / 10,000 chars</span>
                <span>Supports EN · Hinglish · HI · KN · Kanglish · TE · TA</span>
              </div>
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white dark:border-white/10 dark:bg-[#0B232E] p-4 flex flex-col space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.1em] text-cyan-700 dark:text-[#67E8F9]">
                  {result.status === 'blocked' ? (
                    <ShieldAlert className="w-3.5 h-3.5 text-rose-600 dark:text-rose-300" />
                  ) : (
                    <ShieldCheck className="w-3.5 h-3.5" />
                  )}
                  {result.status === 'blocked'
                    ? 'Blocked Before Egress'
                    : outputMode === 'mask'
                      ? 'Local Masked Display'
                      : 'Protected Output'}
                </span>
                <button
                  type="button"
                  disabled={!result.output}
                  onClick={() => void handleCopy()}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:border-cyan-400/50 text-[11px] font-semibold text-slate-700 dark:border-white/10 dark:bg-[#0F2D3A] dark:text-[#CBE0E7] disabled:opacity-40"
                >
                  {copied ? (
                    <Check className="w-3 h-3 text-emerald-500" />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                  {copied ? 'Copied' : 'Copy'}
                </button>
              </div>

              {result.status === 'blocked' ? (
                <div
                  role="alert"
                  className="flex-1 min-h-[200px] rounded-xl border border-rose-200 bg-rose-50 dark:border-rose-400/35 dark:bg-rose-500/15 p-4 text-sm text-rose-800 dark:text-rose-200 flex items-center justify-center text-center"
                >
                  {result.warnings[0] ||
                    'Blocked high-risk credential or secret before external transmission.'}
                </div>
              ) : (
                <pre className="flex-1 min-h-[200px] rounded-xl border border-slate-200 bg-slate-50 dark:border-white/10 dark:bg-[#081E27] p-3.5 text-sm font-mono text-[#07212B] dark:text-[#ECF6F9] whitespace-pre-wrap break-words leading-relaxed">
                  {result.output || 'Protected output will appear here.'}
                </pre>
              )}

              {outputMode === 'mask' && (
                <p className="inline-flex items-center gap-1.5 text-[11px] text-amber-800 dark:text-amber-300">
                  <Eye className="w-3.5 h-3.5 shrink-0" />
                  Partial masking is for local display only — never treat it as anonymisation for
                  external AI.
                </p>
              )}
            </section>
          </div>

          {/* Category Breakdown (Counts only — zero raw values) */}
          <div
            aria-live="polite"
            className="p-4 rounded-2xl border border-slate-200 bg-white dark:border-white/10 dark:bg-[#0B232E] space-y-2.5"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-[0.1em] text-slate-700 dark:text-[#CBE0E7]">
                Detected Categories (Counts Only)
              </h2>
              <span className="text-[11px] font-mono text-slate-500 dark:text-[#9CBCC7]">
                {result.totalSpans} span{result.totalSpans === 1 ? '' : 's'}
              </span>
            </div>
            {categoryEntries.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-[#8FB0BC]">
                No sensitive identifiers detected in the current input.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {categoryEntries.map(([cat, count]) => (
                  <span
                    key={cat}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-cyan-200 bg-cyan-50 text-cyan-800 dark:border-[#22D3EE]/30 dark:bg-[#22D3EE]/15 dark:text-[#67E8F9] text-xs font-mono font-semibold"
                  >
                    {cat.replace(/_/g, ' ')}
                    <span className="px-1.5 py-0.5 rounded-full bg-white text-[#07212B] dark:bg-[#06161D] dark:text-[#ECF6F9] text-[10px]">
                      {count}
                    </span>
                  </span>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
