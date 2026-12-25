'use client';

import React, { useRef, useState } from 'react';
import { ImagePlus, RefreshCw, X } from 'lucide-react';

const ACCEPTED_MIME_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const MAX_INPUT_BYTES = 2 * 1024 * 1024;
const MAX_WIDTH = 256;
const MAX_HEIGHT = 128;

interface LogoUploaderProps {
  logoDataUrl: string;
  onChange: (dataUrl: string) => void;
}

function resizeImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid or corrupted image file.'));
      img.onload = () => {
        const scale = Math.min(1, MAX_WIDTH / img.naturalWidth, MAX_HEIGHT / img.naturalHeight);
        const width = Math.max(1, Math.round(img.naturalWidth * scale));
        const height = Math.max(1, Math.round(img.naturalHeight * scale));

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Could not process image in this browser.'));
          return;
        }
        ctx.clearRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        const webpUrl = canvas.toDataURL('image/webp', 0.85);
        const finalUrl = webpUrl.startsWith('data:image/webp;base64,')
          ? webpUrl
          : canvas.toDataURL('image/png');
        resolve(finalUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export default function LogoUploader({ logoDataUrl, onChange }: LogoUploaderProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [localError, setLocalError] = useState('');

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setLocalError('');

    if (!ACCEPTED_MIME_TYPES.has(file.type)) {
      setLocalError('Please upload a PNG, JPG, or WebP logo.');
      return;
    }
    if (file.size > MAX_INPUT_BYTES) {
      setLocalError('Logo must be 2 MB or smaller.');
      return;
    }

    try {
      const resized = await resizeImageToDataUrl(file);
      if (resized.length > 120_000) {
        setLocalError('Logo is too large after compression. Try a simpler PNG/WebP.');
        return;
      }
      onChange(resized);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Could not load logo.');
    } finally {
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-1.5">
        <label htmlFor="demo-logo-upload" className="text-xs font-medium text-[#334155]">
          Brand Logo (optional)
        </label>
        <span className="text-[10px] font-mono text-[#475569]">PNG / JPG / WebP</span>
      </div>

      <input
        ref={inputRef}
        id="demo-logo-upload"
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="sr-only"
        onChange={(e) => void handleFile(e.target.files?.[0])}
      />

      {logoDataUrl ? (
        <div className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl bg-white border border-slate-900/[0.1]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-lg border border-slate-900/[0.1] bg-slate-900/[0.05] flex items-center justify-center overflow-hidden shrink-0">
              <img
                src={logoDataUrl}
                alt="Uploaded brand logo preview"
                className="max-w-full max-h-full object-contain"
              />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#0F172A] truncate">Logo attached</p>
              <p className="text-[10px] text-[#475569]">Injected live into header</p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              title="Change logo"
              className="p-1.5 rounded-lg border border-slate-900/[0.1] text-[#334155] hover:border-[#60A5FA]/50 hover:text-[#0F172A] transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setLocalError('');
                onChange('');
              }}
              title="Remove logo"
              className="p-1.5 rounded-lg border border-slate-900/[0.1] text-[#334155] hover:border-rose-400/50 hover:text-rose-700 transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="w-full px-3.5 py-2.5 rounded-xl border border-dashed border-slate-900/[0.14] bg-white text-xs text-[#475569] hover:border-[#60A5FA]/50 hover:text-[#334155] transition-colors flex items-center justify-center gap-2"
        >
          <ImagePlus className="w-4 h-4 text-[#2563EB]" />
          <span>Upload logo (max 2 MB, auto-resized)</span>
        </button>
      )}

      {localError && (
        <p role="alert" className="text-[11px] text-rose-700 mt-1">
          {localError}
        </p>
      )}
    </div>
  );
}
