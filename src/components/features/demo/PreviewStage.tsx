'use client';

import React, { useMemo } from 'react';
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

const PREVIEW_NAV_GUARD = `<script data-astras-nav-guard="true">(function(){document.addEventListener('click',function(e){var a=e.target&&e.target.closest?e.target.closest('a[href]'):null;if(!a)return;var raw=(a.getAttribute('href')||'').trim();if(!raw||raw==='#'){e.preventDefault();window.scrollTo({top:0,behavior:'smooth'});return;}var isHash=raw.charAt(0)==='#';var isExternal=/^(?:https?:|mailto:|tel:)/i.test(raw);if(isHash||!isExternal){e.preventDefault();var key=raw.replace(/^#|^\\.?\\//,'').replace(/\\.html?$/i,'').split(/[?#]/)[0].toLowerCase().trim();if(!key||key==='home'||key==='index'){window.scrollTo({top:0,behavior:'smooth'});return;}var el=document.getElementById(key)||document.querySelector('[id*="'+key.replace(/[^a-z0-9_-]/g,'')+'"]');if(el&&el.scrollIntoView){el.scrollIntoView({behavior:'smooth',block:'start'});}return;}e.preventDefault();},true);document.addEventListener('submit',function(e){e.preventDefault();},true);})();</script>`;

function withPreviewNavGuard(html: string): string {
  if (!html || html.includes('data-astras-nav-guard="true"')) return html;
  const closeIdx = html.search(/<\/body>/i);
  if (closeIdx !== -1) {
    return `${html.slice(0, closeIdx)}${PREVIEW_NAV_GUARD}\n${html.slice(closeIdx)}`;
  }
  return `${html}\n${PREVIEW_NAV_GUARD}`;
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

  const safeIframeHtml = useMemo(() => withPreviewNavGuard(previewHtml), [previewHtml]);

  return (
    <div className="h-full w-full min-w-0 lg:rounded-xl border border-[#07212B]/10 dark:border-white/10 bg-white dark:bg-[#0C2530] overflow-hidden shadow-[0_1px_3px_rgba(0,0,0,0.04)] flex flex-col">
      <div className="min-h-12 py-2 px-3 sm:px-4 border-b border-[#07212B]/10 dark:border-white/10 porcelain-sidebar dark:bg-[#091D26]/95 flex flex-wrap items-center justify-between gap-2 shrink-0">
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

      <div className="relative bg-[#EFF5F7] dark:bg-[#071921] flex-1 min-h-0 p-3 sm:p-4 flex justify-center items-stretch overflow-hidden">
        {!previewHtml && !isLoading ? (
          <div className="w-full h-full rounded-xl border border-dashed border-[#0C7C92]/30 dark:border-[#18C4D8]/30 bg-white/90 dark:bg-[#0C2530]/90 flex flex-col items-center justify-center p-6 sm:p-10 text-center space-y-5">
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
              <h2 className="text-lg font-semibold text-[#07212B] dark:text-[#ECF6F9] tracking-[-0.02em]">
                Your live preview renders here
              </h2>
              <p className="text-[13px] text-[#4F6E79] dark:text-[#B5CDD6] leading-relaxed">
                Enter your business details on the left — or click{' '}
                <strong className="text-[#07212B] dark:text-white">Try Example</strong> to generate
                a responsive HTML5 concept right inside this frame.
              </p>
            </div>
          </div>
        ) : (
          <div
            className="relative h-full transition-[width,border-radius] duration-300 motion-reduce:transition-none ease-out rounded-2xl overflow-hidden border border-[#07212B]/12 dark:border-white/15 shadow-[0_4px_12px_rgba(7,33,43,0.06),0_20px_48px_-20px_rgba(7,33,43,0.18)] bg-white flex flex-col"
            style={{
              width: viewport === 'desktop' ? '100%' : '390px',
              maxWidth: '100%',
            }}
          >
            {/* Architectural browser chrome bar */}
            <div className="h-8 px-3 bg-[#F4F8FA] border-b border-[#07212B]/10 flex items-center gap-1.5 shrink-0">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-300/90" aria-hidden="true" />
              <span className="w-2.5 h-2.5 rounded-full bg-amber-300/90" aria-hidden="true" />
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-300/90" aria-hidden="true" />
              <span className="ml-2 px-2.5 py-0.5 rounded-md bg-white border border-[#07212B]/10 text-[10px] font-mono text-[#5A7682] truncate">
                {viewport === 'desktop' ? 'live-preview · desktop' : 'live-preview · 390px mobile'}
              </span>
            </div>
            {safeIframeHtml && (
              <iframe
                key={previewVersion}
                title="Website Design Preview"
                srcDoc={safeIframeHtml}
                sandbox="allow-scripts"
                referrerPolicy="no-referrer"
                className="w-full flex-1 min-h-0 border-0 bg-white block"
              />
            )}

            {isLoading && (
              <div className="absolute inset-0 bg-white/90 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center gap-3 z-10">
                <div className="w-11 h-11 rounded-xl border border-[#07212B]/10 bg-white flex items-center justify-center shadow-sm">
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
