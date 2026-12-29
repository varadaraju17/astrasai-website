'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  Download,
  Globe,
  Loader2,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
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
  'w-full px-3 py-2 text-[13px] rounded-lg bg-white dark:bg-[#0D2A36] border border-[#07212B]/12 dark:border-white/15 text-[#07212B] dark:text-[#EDF6F8] placeholder-[#5B7883] dark:placeholder-[#8FB0BA] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0C7C92] transition-colors';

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
  const [customizeOpen, setCustomizeOpen] = useState(
    Boolean(logoDataUrl || referenceUrl.trim() || referenceNotice)
  );
  const showCustomize =
    customizeOpen || Boolean(logoDataUrl || referenceUrl.trim() || referenceNotice);

  return (
    <div className="min-w-0 rounded-xl border border-[#07212B]/10 dark:border-white/10 bg-white dark:bg-[#0C2530] p-4">
      <div className="flex items-center justify-between gap-2 mb-4 pb-3 border-b border-[#07212B]/10 dark:border-white/10">
        <div>
          <h1 className="text-sm font-semibold text-[#07212B] dark:text-[#EDF6F8]">
            Website Builder
          </h1>
          <p className="text-[11px] text-[#4F6E79] dark:text-[#A9C2CA]">
            Required brief first, optional branding under Customize
          </p>
        </div>
        <button
          type="button"
          onClick={onFillExample}
          className="text-[11px] font-medium px-2.5 py-1 rounded-md border border-[#07212B]/10 dark:border-white/15 bg-[#EFF5F7]/70 dark:bg-white/10 text-[#07212B] dark:text-[#EDF6F8] hover:border-[#0C7C92]/45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0C7C92] transition-colors shrink-0"
        >
          Try Example
        </button>
      </div>

      <form onSubmit={onSubmit} className="space-y-4">
        <div>
          <label
            htmlFor="demo-business-name"
            className="block text-xs font-medium text-[#334155] dark:text-[#C5DCE2] mb-1.5"
          >
            Business Name <span className="text-[#0C7C92] dark:text-[#18C4D8]">*</span>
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

        <div>
          <label
            htmlFor="demo-industry"
            className="block text-xs font-medium text-[#334155] dark:text-[#C5DCE2] mb-1.5"
          >
            Industry <span className="text-[#0C7C92] dark:text-[#18C4D8]">*</span>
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
            <label
              htmlFor="demo-description"
              className="text-xs font-medium text-[#334155] dark:text-[#C5DCE2]"
            >
              Short Description
            </label>
            <span className="text-[10px] font-mono text-[#475569] dark:text-[#8FB0BA]">
              {description.length}/400
            </span>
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
            className="block text-xs font-medium text-[#334155] dark:text-[#C5DCE2] mb-1.5"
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
          <label
            htmlFor="demo-contact"
            className="block text-xs font-medium text-[#334155] dark:text-[#C5DCE2] mb-1.5"
          >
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

        <div className="rounded-xl border border-[#07212B]/10 dark:border-white/10 bg-[#EFF5F7]/50 dark:bg-[#0D2A36]/60">
          <button
            type="button"
            aria-expanded={showCustomize}
            aria-controls="demo-customize-panel"
            onClick={() => setCustomizeOpen((prev) => !prev)}
            className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 text-left text-xs font-semibold text-[#07212B] dark:text-[#EDF6F8] rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0C7C92]"
          >
            <span className="inline-flex items-center gap-2">
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#0C7C92] dark:text-[#18C4D8]" />
              Customize branding &amp; reference
            </span>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-normal text-[#4B6470] dark:text-[#A9C2CA]">
              <span className="hidden sm:inline">Logo, URL, colors</span>
              <ChevronDown
                className={`w-4 h-4 transition-transform ${showCustomize ? 'rotate-180' : ''}`}
              />
            </span>
          </button>

          {showCustomize && (
            <div
              id="demo-customize-panel"
              className="space-y-4 border-t border-[#07212B]/10 dark:border-white/10 px-3.5 py-3.5"
            >
              <LogoUploader logoDataUrl={logoDataUrl} onChange={setLogoDataUrl} />

              <div>
                <label
                  htmlFor="demo-reference-url"
                  className="flex items-center gap-1.5 text-xs font-medium text-[#334155] dark:text-[#C5DCE2] mb-1.5"
                >
                  <Globe className="w-3.5 h-3.5 text-[#0C7C92] dark:text-[#18C4D8]" />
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
                    className="px-3 py-2 rounded-lg border border-[#07212B]/15 dark:border-white/15 bg-white dark:bg-[#143947] text-xs font-medium text-[#0C7C92] dark:text-[#7BE5F2] hover:border-[#0C7C92]/50 disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0C7C92] transition-colors inline-flex items-center gap-1.5 shrink-0"
                  >
                    {isFetchingRef ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Download className="w-3.5 h-3.5" />
                    )}
                    <span>Fetch Info</span>
                  </button>
                </div>
                <p className="text-[11px] text-[#475569] dark:text-[#8FB0BA] mt-1 leading-snug">
                  Auto-fills public headings, copy &amp; navigation items from the URL.
                </p>
                {referenceNotice && (
                  <div
                    role="status"
                    className={`mt-2.5 p-2.5 rounded-xl border text-[11px] flex items-start gap-2 leading-snug ${
                      referenceNotice.status === 'used'
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                        : 'border-amber-200 bg-amber-50 text-amber-800'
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
                  <div className="mt-2.5 grid grid-cols-2 gap-1.5 p-1 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D2A36]">
                    <button
                      type="button"
                      aria-pressed={referenceMode === 'preserve'}
                      onClick={() => setReferenceMode('preserve')}
                      className={`py-1.5 px-2 rounded-lg text-[11px] font-medium transition-colors ${
                        referenceMode === 'preserve'
                          ? 'bg-[#07212B] text-white dark:bg-[#18C4D8] dark:text-[#07212B]'
                          : 'text-[#475569] dark:text-[#A9C2CA] hover:text-[#0F172A] dark:hover:text-white'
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
                          ? 'bg-[#07212B] text-white dark:bg-[#18C4D8] dark:text-[#07212B]'
                          : 'text-[#475569] dark:text-[#A9C2CA] hover:text-[#0F172A] dark:hover:text-white'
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
            </div>
          )}
        </div>

        {error && (
          <div
            role="alert"
            className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2 leading-relaxed"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
            <span>{error}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={isLoading || cooldownLeft > 0}
          style={{ backgroundColor: primaryColor, color: submitTextColor }}
          className="w-full py-3.5 px-5 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 transition-all hover:brightness-110 disabled:opacity-55 disabled:cursor-not-allowed shadow-[0_12px_28px_rgba(0,0,0,0.4)]"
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
