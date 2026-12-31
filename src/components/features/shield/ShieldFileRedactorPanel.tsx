'use client';

import React, { useRef, useState } from 'react';
import { Download, FileCheck2, Lock, ShieldAlert, Upload } from 'lucide-react';
import {
  MAX_REDACT_FILE_BYTES,
  redactFileLocally,
  type FileRedactionOutput,
} from '@/lib/shield/fileRedactor';
import type { ShieldProfile } from '@/lib/shield';

interface ShieldFileRedactorPanelProps {
  profile: ShieldProfile;
  mode: 'typed' | 'legacy';
  blockSecrets: boolean;
}

function triggerDownload(content: string, fileName: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export default function ShieldFileRedactorPanel({
  profile,
  mode,
  blockSecrets,
}: ShieldFileRedactorPanelProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<FileRedactionOutput | null>(null);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setError('');
    setResult(null);
    if (file.size > MAX_REDACT_FILE_BYTES) {
      setError(`File exceeds the ${MAX_REDACT_FILE_BYTES / 1024} KB browser-local limit.`);
      return;
    }
    setBusy(true);
    try {
      const content = await file.text();
      const out = await redactFileLocally({
        fileName: file.name,
        content,
        profile,
        mode,
        blockHighRiskSecrets: blockSecrets,
      });
      setResult(out);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not redact file locally.');
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const categoryEntries = result
    ? Object.entries(result.receipt.categories).sort((a, b) => b[1] - a[1])
    : [];

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-dashed border-slate-300 dark:border-white/20 bg-white dark:bg-[#0B232E] p-7 text-center space-y-3">
        <input
          ref={fileRef}
          id="shield-file-input"
          name="shield-file-input"
          type="file"
          accept=".txt,.md,.csv,.tsv,.json,.log,text/plain,text/csv,application/json"
          className="sr-only"
          onChange={(e) => void handleFile(e.target.files?.[0])}
        />
        <div className="w-11 h-11 mx-auto rounded-2xl border border-cyan-200 bg-cyan-50 dark:border-[#22D3EE]/30 dark:bg-[#102F3D] flex items-center justify-center">
          <Upload className="w-5 h-5 text-cyan-700 dark:text-[#67E8F9]" />
        </div>
        <div className="space-y-1">
          <p className="text-sm font-bold text-[#07212B] dark:text-[#ECF6F9]">
            Redact structured files directly in your browser
          </p>
          <p className="text-xs text-[#475569] dark:text-[#9CBCC7]">
            Supports `.txt`, `.md`, `.csv`, `.tsv`, `.json`, `.log` up to 512 KB. Preserves JSON
            keys/types and CSV headers.
          </p>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={() => fileRef.current?.click()}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#07212B] text-white dark:bg-[#22D3EE] dark:text-[#06161D] text-xs font-semibold disabled:opacity-50"
        >
          <Lock className="w-3.5 h-3.5" />
          {busy ? 'Redacting locally…' : 'Choose File'}
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="p-3 rounded-xl border border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-400/30 dark:bg-rose-500/15 dark:text-rose-200 text-xs flex items-center gap-2"
        >
          <ShieldAlert className="w-4 h-4 shrink-0" />
          {error}
        </div>
      )}

      {result && (
        <div className="rounded-2xl border border-slate-200 bg-white dark:border-white/10 dark:bg-[#0B232E] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <FileCheck2 className="w-5 h-5 text-emerald-600 dark:text-emerald-300" />
              <div>
                <p className="text-sm font-bold text-[#07212B] dark:text-[#ECF6F9]">
                  {result.outputFileName}
                </p>
                <p className="text-[11px] font-mono text-slate-500 dark:text-[#9CBCC7]">
                  {result.receipt.totalRedacted} span(s) redacted · SHA-256 verified · 0 bytes
                  uploaded
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  triggerDownload(
                    result.redactedContent,
                    result.outputFileName,
                    result.receipt.format === 'json'
                      ? 'application/json'
                      : result.receipt.format === 'csv'
                        ? 'text/csv'
                        : 'text/plain;charset=utf-8'
                  )
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#07212B] text-white dark:bg-[#22D3EE] dark:text-[#06161D] text-xs font-semibold"
              >
                <Download className="w-3.5 h-3.5" />
                Download Redacted File
              </button>
              <button
                type="button"
                onClick={() =>
                  triggerDownload(
                    JSON.stringify(result.receipt, null, 2),
                    result.receiptFileName,
                    'application/json'
                  )
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-[#07212B] dark:border-white/15 dark:bg-[#0F2D3A] dark:text-[#ECF6F9] text-xs font-semibold"
              >
                <Download className="w-3.5 h-3.5" />
                Audit Receipt (JSON)
              </button>
            </div>
          </div>

          {categoryEntries.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {categoryEntries.map(([cat, count]) => (
                <span
                  key={cat}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-cyan-200 bg-cyan-50 text-cyan-800 dark:border-[#22D3EE]/30 dark:bg-[#22D3EE]/15 dark:text-[#67E8F9] text-xs font-mono font-semibold"
                >
                  {cat.replace(/_/g, ' ')}
                  <span className="px-1.5 py-0.5 rounded-full bg-white text-[#07212B] dark:bg-[#06161D] dark:text-[#ECF6F9] text-[10px]">
                    {count}
                  </span>
                </span>
              ))}
            </div>
          )}

          {result.receipt.warnings.length > 0 && (
            <p className="text-xs text-amber-800 dark:text-amber-300">
              {result.receipt.warnings.join(' ')}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
