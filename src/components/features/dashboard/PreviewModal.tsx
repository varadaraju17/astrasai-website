'use client';

import React, { useEffect, useState } from 'react';
import { Download, Monitor, Smartphone, X } from 'lucide-react';

interface PreviewModalProps {
  title: string;
  industry: string;
  html: string;
  onClose: () => void;
  onDownload: () => void;
}

export default function PreviewModal({
  title,
  industry,
  html,
  onClose,
  onDownload,
}: PreviewModalProps) {
  const [viewport, setViewport] = useState<'desktop' | 'mobile'>('desktop');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Preview ${title}`}
      className="fixed inset-0 z-[90] bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
      onClick={onClose}
    >
      <div
        className="w-full max-w-6xl h-[88vh] rounded-[24px] border border-white/[0.12] bg-[#0B101C] overflow-hidden shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 sm:px-6 py-3.5 border-b border-white/[0.08] bg-[#0D1426] flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-bold text-[#F5F7FB] truncate">{title}</h3>
            <p className="text-[11px] text-[#94A3B8] truncate">{industry}</p>
          </div>
          <div className="flex items-center gap-2">
            <div className="inline-flex p-1 rounded-xl border border-white/[0.08] bg-[#05070E]">
              <button
                type="button"
                aria-pressed={viewport === 'desktop'}
                onClick={() => setViewport('desktop')}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium inline-flex items-center gap-1 ${
                  viewport === 'desktop' ? 'bg-gradient-to-r from-blue-600 via-indigo-500 to-violet-500 text-white' : 'text-[#94A3B8] hover:text-white'
                }`}
              >
                <Monitor className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Desktop</span>
              </button>
              <button
                type="button"
                aria-pressed={viewport === 'mobile'}
                onClick={() => setViewport('mobile')}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium inline-flex items-center gap-1 ${
                  viewport === 'mobile' ? 'bg-gradient-to-r from-blue-600 via-indigo-500 to-violet-500 text-white' : 'text-[#94A3B8] hover:text-white'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Mobile</span>
              </button>
            </div>
            <button
              type="button"
              onClick={onDownload}
              className="aurora-btn px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Download</span>
            </button>
            <button
              type="button"
              aria-label="Close preview"
              onClick={onClose}
              className="p-2 rounded-xl border border-white/[0.1] text-[#CBD5E1] hover:text-white hover:bg-white/[0.06]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 bg-[#05070E] p-3 sm:p-5 flex justify-center overflow-hidden">
          <iframe
            title={`Saved Preview: ${title}`}
            srcDoc={html}
            sandbox="allow-scripts"
            referrerPolicy="no-referrer"
            className="h-full border border-white/[0.1] rounded-xl bg-white transition-[width] duration-300"
            style={{ width: viewport === 'desktop' ? '100%' : '390px', maxWidth: '100%' }}
          />
        </div>
      </div>
    </div>
  );
}
