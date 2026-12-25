'use client';

import React, { useMemo } from 'react';
import Link from 'next/link';
import { AlertCircle, ArrowUpRight, CheckCircle2, Download, Globe, Loader2, ShieldCheck, Sparkles } from 'lucide-react';
import type { ReferenceMode, ThemeMode } from '@/types';
import ColorThemePicker from '@/components/features/demo/ColorThemePicker';
import LogoUploader from '@/components/features/demo/LogoUploader';
import { getContrastTextColor } from '@/components/features/demo/presets';

interface DesignBriefFormProps {
  businessName: string;
  setBusinessName: (v: string) => void;
  industry: string;
  setIndustry: (v: string) => void;
  logoDataUrl: string;
  setLogoDataUrl: (v: string) => void;
  description: string;
  setDescription: (v: string) => void;
  services: string;
  setServices: (v: string) => void;
  contact: string;
  setContact: (v: string) => void;
  referenceUrl: string;
  setReferenceUrl: (v: string) => void;
  referenceMode: ReferenceMode;
  setReferenceMode: (v: ReferenceMode) => void;
  primaryColor: string;
  setPrimaryColor: (v: string) => void;
  accentColor: string;
  setAccentColor: (v: string) => void;
  theme: ThemeMode;
  setTheme: (v: ThemeMode) => void;
  isLoading: boolean;
  isFetchingRef: boolean;
  cooldownLeft: number;
  error: string;
  referenceNotice: { status: 'used' | 'unavailable'; note: string } | null;
  onFetchReference: () => void;
  onFillExample: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

const INPUT_CLASS =
  'w-full px-3.5 py-2.5 text-sm rounded-xl bg-white border border-slate-900/[0.1] text-[#0F172A] placeholder-[#64748B]/65 focus:outline-none focus:border-[#3B82F6] transition-colors';

export default function DesignBriefForm(props: DesignBriefFormProps) {
  const {
    businessName,
    setBusinessName,
    industry,
    setIndustry,
    logoDataUrl,
    setLogoDataUrl,
    description,
    setDescription,
    services,
    setServices,
    contact,
    setContact,
    referenceUrl,
    setReferenceUrl,
    referenceMode,
    setReferenceMode,
    primaryColor,
    setPrimaryColor,
    accentColor,
    setAccentColor,
    theme,
    setTheme,
    isLoading,
    isFetchingRef,
    cooldownLeft,
    error,
    referenceNotice,
    onFetchReference,
    onFillExample,
    onSubmit,
  } = props;

  const submitTextColor = useMemo(() => getContrastTextColor(primaryColor), [primaryColor]);

  return (
    <div className="lg:col-span-4 min-w-0 rounded-[26px] border border-slate-900/[0.1] bg-[#F3F5FA] p-6 sm:p-7 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
      <div className="flex items-center justify-between gap-3 mb-5 pb-4 border-b border-slate-900/[0.08]">
        <div>
          <h2 className="text-lg font-bold text-[#0F172A]">Design Brief</h2>
          <p className="text-xs text-[#475569] mt-0.5">Customize details, colors &amp; theme</p>
        </div>
        <button
          type="button"
          onClick={onFillExample}
          className="text-[11px] font-medium px-2.5 py-1.5 rounded-lg border border-slate-900/[0.1] bg-white text-[#4F46E5] hover:border-[#3B82F6]/50 hover:text-[#0F172A] transition-colors shrink-0"
        >
          Try Example
        </button>
      </div>

      <form onSubmit={onSubmit} className="space-y-4">
        <div>
          <label
            htmlFor="demo-business-name"
            className="block text-xs font-medium text-[#334155] mb-1.5"
          >
            Business Name <span className="text-[#2563EB]">*</span>
          </label>
          <input
            id="demo-business-name"
            type="text"
            required
            maxLength={80}
            placeholder="e.g., Horizon Architecture"
            value={businessName}
            onChange={(e) => setBusinessName(e.target.value)}
            className={INPUT_CLASS}
          />
        </div>

        <LogoUploader logoDataUrl={logoDataUrl} onChange={setLogoDataUrl} />

        <div>
          <label
            htmlFor="demo-industry"
            className="block text-xs font-medium text-[#334155] mb-1.5"
          >
            Industry <span className="text-[#2563EB]">*</span>
          </label>
          <input
            id="demo-industry"
            type="text"
            required
            maxLength={60}
            placeholder="e.g., Interior Design, SaaS, Cafe"
            value={industry}
            onChange={(e) => setIndustry(e.target.value)}
            className={INPUT_CLASS}
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label htmlFor="demo-description" className="text-xs font-medium text-[#334155]">
              Short Description
            </label>
            <span className="text-[10px] font-mono text-[#475569]">{description.length}/400</span>
          </div>
          <textarea
            id="demo-description"
            rows={3}
            maxLength={400}
            placeholder="What makes your business unique?"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className={`${INPUT_CLASS} resize-none`}
          />
        </div>

        <div>
          <label
            htmlFor="demo-services"
            className="block text-xs font-medium text-[#334155] mb-1.5"
          >
            Services (comma-separated)
          </label>
          <input
            id="demo-services"
            type="text"
            maxLength={300}
            placeholder="Web Design, SEO, Branding, AI Chatbots"
            value={services}
            onChange={(e) => setServices(e.target.value)}
            className={INPUT_CLASS}
          />
        </div>

        <div>
          <label htmlFor="demo-contact" className="block text-xs font-medium text-[#334155] mb-1.5">
            Contact / CTA (optional)
          </label>
          <input
            id="demo-contact"
            type="text"
            maxLength={120}
            placeholder="Book a Call · hello@example.com"
            value={contact}
            onChange={(e) => setContact(e.target.value)}
            className={INPUT_CLASS}
          />
        </div>

        <div>
          <label
            htmlFor="demo-reference-url"
            className="flex items-center gap-1.5 text-xs font-medium text-[#334155] mb-1.5"
          >
            <Globe className="w-3.5 h-3.5 text-[#2563EB]" />
            Old / Reference Website (optional)
          </label>
          <div className="flex items-center gap-2">
            <input
              id="demo-reference-url"
              type="url"
              maxLength={300}
              placeholder="https://your-old-website.com"
              value={referenceUrl}
              onChange={(e) => setReferenceUrl(e.target.value)}
              className={`${INPUT_CLASS} flex-1 min-w-0`}
            />
            <button
              type="button"
              onClick={onFetchReference}
              disabled={!referenceUrl.trim() || isFetchingRef || isLoading}
              title="Auto-fill brief from this public URL"
              className="px-3 py-2.5 rounded-xl border border-slate-900/[0.1] bg-white text-xs font-medium text-[#4F46E5] hover:border-[#60A5FA]/50 hover:text-[#0F172A] disabled:opacity-40 disabled:cursor-not-allowed transition-colors inline-flex items-center gap-1.5 shrink-0"
            >
              {isFetchingRef ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              <span>Fetch Info</span>
            </button>
          </div>
          <p className="text-[11px] text-[#475569] mt-1 leading-snug">
            Auto-fills public headings, copy &amp; navigation items from the URL.
          </p>
          {referenceNotice && (
            <div
              role="status"
              className={`mt-2.5 p-2.5 rounded-xl border text-[11px] flex items-start gap-2 leading-snug ${
                referenceNotice.status === 'used'
                  ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-700'
                  : 'border-amber-400/30 bg-amber-500/10 text-amber-700'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <div className="space-y-1 min-w-0">
                <p className="break-words">{referenceNotice.note}</p>
                <Link
                  href="/tools/url-inspector"
                  className="inline-flex items-center gap-1 font-semibold underline decoration-current/40 hover:decoration-current"
                >
                  Open full URL Inspector <ArrowUpRight className="w-3 h-3" />
                </Link>
              </div>
            </div>
          )}
          {referenceUrl.trim() && (
            <div className="mt-2.5 grid grid-cols-2 gap-1.5 p-1 rounded-xl border border-slate-900/[0.08] bg-white">
              <button
                type="button"
                aria-pressed={referenceMode === 'preserve'}
                onClick={() => setReferenceMode('preserve')}
                className={`py-1.5 px-2 rounded-lg text-[11px] font-medium transition-colors ${
                  referenceMode === 'preserve'
                    ? 'bg-gradient-to-r from-blue-600 via-indigo-500 to-violet-500 text-white'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                Keep Original Copy
              </button>
              <button
                type="button"
                aria-pressed={referenceMode === 'rewrite'}
                onClick={() => setReferenceMode('rewrite')}
                className={`py-1.5 px-2 rounded-lg text-[11px] font-medium transition-colors ${
                  referenceMode === 'rewrite'
                    ? 'bg-gradient-to-r from-blue-600 via-indigo-500 to-violet-500 text-white'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                Rewrite &amp; Modernize
              </button>
            </div>
          )}
        </div>

        <ColorThemePicker
          primaryColor={primaryColor}
          setPrimaryColor={setPrimaryColor}
          accentColor={accentColor}
          setAccentColor={setAccentColor}
          theme={theme}
          setTheme={setTheme}
        />

        {error && (
          <div
            role="alert"
            className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/35 text-rose-700 text-xs flex items-start gap-2 leading-relaxed"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-700" />
            <span>{error}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={isLoading || cooldownLeft > 0}
          style={{ backgroundColor: primaryColor, color: submitTextColor }}
          className="w-full py-3.5 px-5 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 transition-all hover:brightness-110 disabled:opacity-55 disabled:cursor-not-allowed shadow-[0_12px_28px_rgba(15,23,42,0.08)]"
        >
          {isLoading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Designing preview...</span>
            </>
          ) : cooldownLeft > 0 ? (
            <span>Ready again in {cooldownLeft}s</span>
          ) : (
            <>
              <Sparkles className="w-4 h-4" />
              <span>Generate Live Preview</span>
            </>
          )}
        </button>

        <p className="flex items-start gap-2 text-[11px] text-[#475569] leading-relaxed pt-1">
          <ShieldCheck className="w-3.5 h-3.5 text-[#2563EB] shrink-0 mt-0.5" />
          <span>
            Demo previews are generated by AI in an isolated sandbox. Please do not enter
            confidential, financial, or personal data.
          </span>
        </p>
      </form>
    </div>
  );
}
