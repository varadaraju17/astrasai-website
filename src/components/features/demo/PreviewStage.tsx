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
    <div className="h-full w-full min-w-0 lg:rounded-xl border border-[#07212B]/10 bg-white overflow-hidden shadow-[0_1px_3px_rgba(0,0,0,0.04)] flex flex-col">
      <div className="min-h-12 py-2 px-3 sm:px-4 border-b border-slate-200/80 porcelain-sidebar flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2">
          <div className="inline-flex p-0.5 rounded-lg border border-[#07212B]/10 bg-white">
            <button
              type="button"
              aria-label="Desktop"
              aria-pressed={viewport === 'desktop'}
              onClick={() => setViewport('desktop')}
              className={`px-2.5 py-1 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                viewport === 'desktop'
                  ? 'bg-[#07212B] text-white'
                  : 'text-[#385763] hover:text-[#07212B]'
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
              className={`px-2.5 py-1 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                viewport === 'mobile'
                  ? 'bg-[#07212B] text-white'
                  : 'text-[#385763] hover:text-[#07212B]'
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
            className="px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium text-[#334155] hover:border-[#60A5FA]/50 hover:text-[#0F172A] disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center gap-1.5 transition-colors"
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
              className="px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium text-[#334155] hover:border-[#60A5FA]/50 hover:text-[#0F172A] disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center gap-1.5 transition-colors"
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
            className="px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium text-[#334155] hover:border-[#60A5FA]/50 hover:text-[#0F172A] disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center gap-1.5 transition-colors"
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
          className={`px-4 py-2 border-b text-xs flex items-center gap-2 shrink-0 ${
            referenceNotice.status === 'used'
              ? 'bg-blue-50 border-blue-200 text-blue-900'
              : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}
        >
          <Info className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{referenceNotice.note}</span>
        </div>
      )}

      <div className="relative bg-[#EFF5F7] flex-1 min-h-0 p-3 sm:p-4 flex justify-center items-stretch overflow-hidden">
        {!previewHtml && !isLoading ? (
          <div className="w-full h-full rounded-xl border border-dashed border-[#0C7C92]/30 bg-white/90 flex flex-col items-center justify-center p-6 sm:p-10 text-center space-y-5">
            <div className="w-full max-w-md rounded-xl border border-[#07212B]/10 bg-[#EFF5F7] overflow-hidden shadow-sm">
              <div className="px-3 py-2 border-b border-[#07212B]/10 flex items-center gap-1.5 bg-white">
                <span className="w-2 h-2 rounded-full bg-[#07212B]/20" />
                <span className="w-2 h-2 rounded-full bg-[#0C7C92]/35" />
                <span className="w-2 h-2 rounded-full bg-[#C97A1B]/45" />
                <span className="ml-2 h-2 w-32 rounded-full bg-[#07212B]/10" />
              </div>
              <div className="p-5 space-y-3.5">
                <div className="space-y-2 flex flex-col items-center">
                  <span
                    className="h-2.5 w-16 rounded-full opacity-90"
                    style={{ backgroundColor: accentColor || '#0C7C92' }}
                  />
                  <span className="h-4 w-3/4 rounded bg-[#07212B]/15" />
                  <span className="h-2.5 w-2/3 rounded bg-[#0C7C92]/15" />
                  <span
                    className="mt-1 h-7 w-28 rounded-lg"
                    style={{ backgroundColor: primaryColor || '#07212B' }}
                  />
                </div>
                <div className="grid grid-cols-3 gap-2 pt-2">
                  <span className="h-12 rounded-lg bg-white border border-[#0C7C92]/15" />
                  <span className="h-12 rounded-lg bg-white border border-[#0C7C92]/15" />
                  <span className="h-12 rounded-lg bg-white border border-[#C97A1B]/20" />
                </div>
              </div>
            </div>
            <div className="space-y-1.5 max-w-md">
              <h2 className="text-lg font-semibold text-[#07212B] tracking-[-0.02em]">
                Your live preview renders here
              </h2>
              <p className="text-[13px] text-[#4F6E79] leading-relaxed">
                Enter your business details on the left — or click{' '}
                <strong className="text-[#07212B]">Try Example</strong> to generate a responsive
                HTML5 concept right inside this frame.
              </p>
            </div>
          </div>
        ) : (
          <div
            className="relative h-full transition-[width] duration-300 motion-reduce:transition-none ease-out rounded-xl overflow-hidden border border-[#07212B]/10 shadow-sm bg-white"
            style={{
              width: viewport === 'desktop' ? '100%' : '390px',
              maxWidth: '100%',
            }}
          >
            {previewHtml && (
              <iframe
                key={previewVersion}
                title="Website Design Preview"
                srcDoc={previewHtml}
                sandbox="allow-scripts"
                referrerPolicy="no-referrer"
                className="w-full h-full border-0 bg-white block"
              />
            )}

            {isLoading && (
              <div className="absolute inset-0 bg-white/90 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center gap-3 z-10">
                <div
                  className="w-11 h-11 rounded-xl border border-[#07212B]/10 bg-white flex items-center justify-center shadow-sm"
                >
                  <Loader2 className="w-5 h-5 animate-spin" style={{ color: primaryColor }} />
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-[#07212B]">Designing your website…</p>
                  <p className="text-xs text-[#4F6E79]">
                    Crafting layout, copy, palette, and responsive sections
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
