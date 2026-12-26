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
      className="fixed inset-0 m-auto h-[88dvh] max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] max-w-6xl overflow-hidden rounded-xl border border-[#07212B]/10 bg-white p-0 text-[#07212B] shadow-2xl backdrop:bg-black/50 backdrop:backdrop-blur-sm sm:w-[calc(100%-3rem)]"
    >
      <div className="flex h-full flex-col">
        <div className="px-4 sm:px-6 py-3.5 border-b border-slate-200 bg-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-bold text-[#0F172A] break-words">{title}</h3>
            <p className="text-[11px] text-[#475569] break-words">{industry}</p>
          </div>
          <div className="flex items-center gap-2">
            <div className="inline-flex p-1 rounded-xl border border-slate-200 bg-slate-50">
              <button
                type="button"
                aria-label="Desktop"
                aria-pressed={viewport === 'desktop'}
                onClick={() => setViewport('desktop')}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium inline-flex items-center gap-1 ${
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
                className={`px-2.5 py-1 rounded-lg text-xs font-medium inline-flex items-center gap-1 ${
                  viewport === 'mobile'
                    ? 'bg-[#07212B] text-white'
                    : 'text-[#385763] hover:text-[#07212B]'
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
              className="px-3 py-1.5 rounded-lg bg-[#07212B] hover:bg-[#0A3140] text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Download</span>
            </button>
            <button
              type="button"
              aria-label="Close preview"
              data-initial-focus
              onClick={onClose}
              className="p-2 rounded-lg border border-[#07212B]/10 text-[#385763] hover:text-[#07212B] hover:bg-[#EFF5F7]/70"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1 bg-slate-50 p-3 sm:p-5 flex justify-center overflow-hidden">
          <iframe
            title={`Saved Preview: ${title}`}
            srcDoc={html}
            sandbox="allow-scripts"
            referrerPolicy="no-referrer"
            className="h-full border border-[#07212B]/10 rounded-xl bg-white transition-[width] duration-300 motion-reduce:transition-none"
            style={{ width: viewport === 'desktop' ? '100%' : '390px', maxWidth: '100%' }}
          />
        </div>
      </div>
    </dialog>
  );
}
