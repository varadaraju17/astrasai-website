'use client';

import React from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  BookmarkCheck,
  BookmarkPlus,
  Download,
  Info,
  Loader2,
  Monitor,
  RefreshCw,
  Smartphone,
} from 'lucide-react';
import type { ViewportMode } from '@/types';

interface PreviewStageProps {
  viewport: ViewportMode;
  setViewport: (v: ViewportMode) => void;
  previewHtml: string;
  previewVersion: number;
  isLoading: boolean;
  cooldownLeft: number;
  primaryColor: string;
  accentColor: string;
  referenceNotice: { status: 'used' | 'unavailable'; note: string } | null;
  onRegenerate: () => void;
  onDownload: () => void;
  onSave?: () => void;
  isSaving?: boolean;
  isSaved?: boolean;
}

export default function PreviewStage(props: PreviewStageProps) {
  const {
    viewport,
    setViewport,
    previewHtml,
    previewVersion,
    isLoading,
    cooldownLeft,
    primaryColor,
    accentColor,
    referenceNotice,
    onRegenerate,
    onDownload,
    onSave,
    isSaving = false,
    isSaved = false,
  } = props;

  return (
    <div className="lg:col-span-8 h-full min-w-0 rounded-[26px] border border-slate-900/[0.1] bg-[#F3F5FA] overflow-hidden shadow-[0_30px_90px_rgba(15,23,42,0.08)] flex flex-col">
      <div className="px-4 sm:px-5 py-3.5 border-b border-slate-900/[0.08] bg-[#F3F5FA] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="inline-flex p-1 rounded-xl border border-slate-900/[0.08] bg-white">
            <button
              type="button"
              aria-label="Desktop"
              aria-pressed={viewport === 'desktop'}
              onClick={() => setViewport('desktop')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-all ${
                viewport === 'desktop'
                  ? 'bg-gradient-to-r from-blue-600 via-indigo-500 to-violet-500 text-white'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              <Monitor className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Desktop</span>
            </button>
            <button
              type="button"
              aria-label="Mobile"
              aria-pressed={viewport === 'mobile'}
              onClick={() => setViewport('mobile')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-all ${
                viewport === 'mobile'
                  ? 'bg-gradient-to-r from-blue-600 via-indigo-500 to-violet-500 text-white'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Mobile</span>
            </button>
          </div>
          <span className="hidden md:inline-block text-[11px] font-mono text-[#475569] pl-1">
            {viewport === 'desktop' ? '100%' : '390px'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            aria-label="Regenerate"
            onClick={onRegenerate}
            disabled={isLoading || !previewHtml || cooldownLeft > 0}
            className="px-3 py-1.5 rounded-xl border border-slate-900/[0.1] bg-white text-xs font-medium text-[#334155] hover:border-[#60A5FA]/50 hover:text-[#0F172A] disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center gap-1.5 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Regenerate</span>
          </button>

          {onSave && (
            <button
              type="button"
              aria-label={isSaved ? 'Saved' : 'Save'}
              onClick={onSave}
              disabled={!previewHtml || isSaving || isSaved}
              className="px-3 py-1.5 rounded-xl border border-slate-900/[0.1] bg-white text-xs font-medium text-[#334155] hover:border-[#60A5FA]/50 hover:text-[#0F172A] disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center gap-1.5 transition-colors"
            >
              {isSaving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : isSaved ? (
                <BookmarkCheck className="w-3.5 h-3.5 text-emerald-700" />
              ) : (
                <BookmarkPlus className="w-3.5 h-3.5" />
              )}
              <span className="hidden sm:inline">{isSaved ? 'Saved' : 'Save'}</span>
            </button>
          )}

          <button
            type="button"
            aria-label="Download HTML"
            onClick={onDownload}
            disabled={!previewHtml}
            className="px-3 py-1.5 rounded-xl border border-slate-900/[0.1] bg-white text-xs font-medium text-[#334155] hover:border-[#60A5FA]/50 hover:text-[#0F172A] disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center gap-1.5 transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Download HTML</span>
          </button>

          <Link
            href="/contact"
            className="aurora-btn px-3.5 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
          >
            Request Full Build
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      {referenceNotice && (
        <div
          className={`px-4 sm:px-5 py-2.5 border-b text-xs flex items-center gap-2 ${
            referenceNotice.status === 'used'
              ? 'bg-[#3B82F6]/10 border-[#3B82F6]/25 text-[#1D4ED8]'
              : 'bg-amber-500/10 border-amber-500/25 text-amber-700'
          }`}
        >
          <Info className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{referenceNotice.note}</span>
        </div>
      )}

      <div className="relative bg-white flex-1 min-h-[640px] p-3 sm:p-5 flex justify-center items-stretch">
        {!previewHtml && !isLoading ? (
          <div className="w-full rounded-2xl border border-dashed border-slate-900/[0.1] bg-[#F3F5FA]/70 flex flex-col items-center justify-center p-8 sm:p-12 text-center space-y-6">
            <div className="w-full max-w-md rounded-2xl border border-slate-900/[0.08] bg-white overflow-hidden shadow-2xl">
              <div className="px-3.5 py-2.5 border-b border-slate-900/[0.08] flex items-center gap-1.5 bg-slate-900/[0.03]">
                <span className="w-2.5 h-2.5 rounded-full bg-slate-900/[0.05]" />
                <span className="w-2.5 h-2.5 rounded-full bg-slate-900/[0.05]" />
                <span className="w-2.5 h-2.5 rounded-full bg-slate-900/[0.05]" />
                <span className="ml-2 h-2.5 w-36 rounded-full bg-slate-900/[0.05]" />
              </div>
              <div className="p-5 space-y-4">
                <div className="space-y-2 flex flex-col items-center">
                  <span
                    className="h-3 w-20 rounded-full opacity-80"
                    style={{ backgroundColor: accentColor }}
                  />
                  <span className="h-5 w-3/4 rounded-md bg-slate-900/[0.05]" />
                  <span className="h-3 w-2/3 rounded-md bg-slate-900/[0.05]" />
                  <span
                    className="mt-2 h-7 w-28 rounded-lg opacity-90"
                    style={{ backgroundColor: primaryColor }}
                  />
                </div>
                <div className="grid grid-cols-3 gap-2.5 pt-2">
                  <span className="h-14 rounded-xl bg-slate-900/[0.03] border border-slate-900/[0.08]" />
                  <span className="h-14 rounded-xl bg-slate-900/[0.03] border border-slate-900/[0.08]" />
                  <span className="h-14 rounded-xl bg-slate-900/[0.03] border border-slate-900/[0.08]" />
                </div>
              </div>
            </div>
            <div className="space-y-2 max-w-md">
              <h3 className="text-xl font-bold text-[#0F172A]">Your Custom Preview Appears Here</h3>
              <p className="text-sm text-[#475569] leading-relaxed">
                Enter your business name, industry, and favorite color palette on the left—or click{' '}
                <strong className="text-[#334155]">Try Example</strong> to generate a responsive
                HTML5 demo instantly.
              </p>
            </div>
          </div>
        ) : (
          <div
            className="relative transition-[width] duration-300 motion-reduce:transition-none ease-out rounded-xl overflow-hidden border border-slate-900/[0.1] shadow-2xl bg-white"
            style={{
              width: viewport === 'desktop' ? '100%' : '390px',
              maxWidth: '100%',
              minHeight: '620px',
            }}
          >
            {previewHtml && (
              <iframe
                key={previewVersion}
                title="Website Design Preview"
                srcDoc={previewHtml}
                sandbox="allow-scripts"
                referrerPolicy="no-referrer"
                className="w-full h-full min-h-[620px] border-0 bg-white block"
              />
            )}

            {isLoading && (
              <div className="absolute inset-0 bg-white/85 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center gap-4 z-10">
                <div
                  className="w-12 h-12 rounded-2xl border border-slate-900/[0.14] flex items-center justify-center"
                  style={{ backgroundColor: `${primaryColor}28` }}
                >
                  <Loader2 className="w-6 h-6 animate-spin" style={{ color: accentColor }} />
                </div>
                <div className="space-y-1">
                  <p className="text-base font-semibold text-[#0F172A]">Designing preview...</p>
                  <p className="text-xs text-[#475569]">
                    Crafting layout, copy, color palette, and responsive sections
                  </p>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
