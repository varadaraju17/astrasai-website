'use client';

import React, { useState } from 'react';
import { useModalDialog } from '@/components/ui/useModalDialog';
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

  const dialogRef = useModalDialog(true);

  return (
    <dialog
      ref={dialogRef}
      aria-label={`Preview ${title}`}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="fixed inset-0 m-auto h-[88dvh] max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] max-w-6xl overflow-hidden rounded-[24px] border border-white/[0.12] bg-[#0B101C] p-0 text-[#F5F7FB] shadow-2xl backdrop:bg-black/80 backdrop:backdrop-blur-sm sm:w-[calc(100%-3rem)]"
    >
      <div className="flex h-full flex-col">
        <div className="px-4 sm:px-6 py-3.5 border-b border-white/[0.08] bg-[#0D1426] flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-bold text-[#F5F7FB] break-words">{title}</h3>
            <p className="text-[11px] text-[#94A3B8] break-words">{industry}</p>
          </div>
          <div className="flex items-center gap-2">
            <div className="inline-flex p-1 rounded-xl border border-white/[0.08] bg-[#05070E]">
              <button
                type="button"
                aria-label="Desktop"
                aria-pressed={viewport === 'desktop'}
                onClick={() => setViewport('desktop')}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium inline-flex items-center gap-1 ${
                  viewport === 'desktop'
                    ? 'bg-gradient-to-r from-blue-600 via-indigo-500 to-violet-500 text-white'
                    : 'text-[#94A3B8] hover:text-white'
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
                className={`px-2.5 py-1 rounded-lg text-xs font-medium inline-flex items-center gap-1 ${
                  viewport === 'mobile'
                    ? 'bg-gradient-to-r from-blue-600 via-indigo-500 to-violet-500 text-white'
                    : 'text-[#94A3B8] hover:text-white'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Mobile</span>
              </button>
            </div>
            <button
              type="button"
              aria-label="Download"
              onClick={onDownload}
              className="aurora-btn px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Download</span>
            </button>
            <button
              type="button"
              aria-label="Close preview"
              data-initial-focus
              onClick={onClose}
              className="p-2 rounded-xl border border-white/[0.1] text-[#CBD5E1] hover:text-white hover:bg-white/[0.06]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1 bg-[#05070E] p-3 sm:p-5 flex justify-center overflow-hidden">
          <iframe
            title={`Saved Preview: ${title}`}
            srcDoc={html}
            sandbox="allow-scripts"
            referrerPolicy="no-referrer"
            className="h-full border border-white/[0.1] rounded-xl bg-white transition-[width] duration-300 motion-reduce:transition-none"
            style={{ width: viewport === 'desktop' ? '100%' : '390px', maxWidth: '100%' }}
          />
        </div>
      </div>
    </dialog>
  );
}
