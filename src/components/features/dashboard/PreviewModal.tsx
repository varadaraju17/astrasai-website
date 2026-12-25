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
      className="fixed inset-0 m-auto h-[88dvh] max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] max-w-6xl overflow-hidden rounded-[24px] border border-slate-900/[0.1] bg-white p-0 text-[#0F172A] shadow-2xl backdrop:bg-slate-900/40 backdrop:backdrop-blur-sm sm:w-[calc(100%-3rem)]"
    >
      <div className="flex h-full flex-col">
        <div className="px-4 sm:px-6 py-3.5 border-b border-slate-900/[0.08] bg-[#F3F5FA] flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-bold text-[#0F172A] break-words">{title}</h3>
            <p className="text-[11px] text-[#475569] break-words">{industry}</p>
          </div>
          <div className="flex items-center gap-2">
            <div className="inline-flex p-1 rounded-xl border border-slate-900/[0.08] bg-white">
              <button
                type="button"
                aria-label="Desktop"
                aria-pressed={viewport === 'desktop'}
                onClick={() => setViewport('desktop')}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium inline-flex items-center gap-1 ${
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
                className={`px-2.5 py-1 rounded-lg text-xs font-medium inline-flex items-center gap-1 ${
                  viewport === 'mobile'
                    ? 'bg-gradient-to-r from-blue-600 via-indigo-500 to-violet-500 text-white'
                    : 'text-[#475569] hover:text-[#0F172A]'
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
              className="p-2 rounded-xl border border-slate-900/[0.1] text-[#334155] hover:text-[#0F172A] hover:bg-slate-900/[0.05]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1 bg-white p-3 sm:p-5 flex justify-center overflow-hidden">
          <iframe
            title={`Saved Preview: ${title}`}
            srcDoc={html}
            sandbox="allow-scripts"
            referrerPolicy="no-referrer"
            className="h-full border border-slate-900/[0.1] rounded-xl bg-white transition-[width] duration-300 motion-reduce:transition-none"
            style={{ width: viewport === 'desktop' ? '100%' : '390px', maxWidth: '100%' }}
          />
        </div>
      </div>
    </dialog>
  );
}
