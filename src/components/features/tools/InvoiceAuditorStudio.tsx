'use client';

import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  Copy,
  Download,
  Image as ImageIcon,
  Loader2,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { useAuth } from '@/components/features/auth/AuthContext';
import { auditInvoiceLineItems, extractLineItemsFromCsv } from '@/lib/agent/skills/invoiceAudit';
import type { InvoiceAuditResult } from '@/lib/agent/types';

const SAMPLE_CSV = `Date,Vendor,InvoiceNo,Description,Amount
2026-12-01,CloudHost,INV-101,Server Plan,2500
2026-12-03,CloudHost,INV-101,Server Plan,2500
2026-12-05,SaaSDesk,INV-204,Monthly Seat,1200
2026-12-12,SaaSDesk,INV-219,Monthly Seat,1200
2026-12-18,AdBoost,INV-305,Search Campaign,1000
2026-12-20,AdBoost,INV-322,Search Campaign,1850`;

export default function InvoiceAuditorStudio() {
  const { profile } = useAuth();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [csvText, setCsvText] = useState('');
  const [sourceLabel, setSourceLabel] = useState('');
  const [currency, setCurrency] = useState<'INR' | 'USD'>('INR');
  const [error, setError] = useState('');
  const [importing, setImporting] = useState(false);
  const [result, setResult] = useState<InvoiceAuditResult | null>(null);
  const [copied, setCopied] = useState(false);

  const [pendingImage, setPendingImage] = useState<File | null>(null);
  const [pendingImageUrl, setPendingImageUrl] = useState('');
  const [imageConsent, setImageConsent] = useState(false);

  const clearPendingImage = () => {
    setPendingImage(null);
    setPendingImageUrl('');
    setImageConsent(false);
  };

  const formatAmount = (amount: number, code: string) =>
    `${code} ${amount.toLocaleString(code === 'INR' ? 'en-IN' : 'en-US')}`;

  const runAudit = (source: string, fallbackCurrency: 'INR' | 'USD' = currency) => {
    setError('');
    const extracted = extractLineItemsFromCsv(source, fallbackCurrency);
    if (extracted.error) {
      setResult(null);
      setError(extracted.error);
      return;
    }
    setResult(auditInvoiceLineItems(extracted.items));
  };

  const handleCurrencyChange = (next: 'INR' | 'USD') => {
    setCurrency(next);
    if (csvText.trim()) {
      runAudit(csvText, next);
    }
  };

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setError('');
    const lower = file.name.toLowerCase();
    const isCsv = lower.endsWith('.csv') || file.type === 'text/csv';
    const isOffice = /\.(xlsx|docx|pdf)$/i.test(lower);
    const isImage = /\.(png|jpe?g|webp)$/i.test(lower) || file.type.startsWith('image/');

    if (isCsv) {
      if (file.size > 2 * 1024 * 1024) {
        setError('Please upload a CSV file up to 2 MB.');
        return;
      }
      clearPendingImage();
      const text = await file.text();
      setCsvText(text);
      setSourceLabel(file.name);
      runAudit(text);
      return;
    }

    if (file.size > 3_500_000) {
      setError('Uploaded files must be 3.5 MB or smaller.');
      return;
    }

    if (isImage) {
      const reader = new FileReader();
      reader.onload = () => {
        setPendingImage(file);
        setPendingImageUrl(typeof reader.result === 'string' ? reader.result : '');
        setImageConsent(false);
      };
      reader.readAsDataURL(file);
      return;
    }

    if (!isOffice) {
      setError('Supported formats: .csv, .xlsx, .docx, .pdf, .png, .jpg, and .webp.');
      return;
    }

    clearPendingImage();
    setImporting(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('mode', 'invoice');
      const res = await fetch('/api/tools/parse-file', {
        method: 'POST',
        body: formData,
      });
      const data = (await res.json().catch(() => null)) as {
        text?: string;
        csvText?: string;
        filename?: string;
        error?: string;
      } | null;
      if (!res.ok || !data?.text) {
        setError(data?.error || 'Could not read that file. Try CSV, Excel, or a clear receipt image.');
        return;
      }
      const nextContent = data.csvText?.trim() || data.text;
      setCsvText(nextContent);
      setSourceLabel(data.filename || file.name);
      if (data.csvText?.trim()) {
        runAudit(data.csvText);
      } else {
        setResult(null);
        setError(
          'Text was extracted from that document, but no spreadsheet table was detected. Review or paste CSV headers (Date, Vendor, Amount), or upload a receipt photo.'
        );
      }
    } catch {
      setError('Network error while reading that file.');
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleExtractImage = async () => {
    if (!pendingImage) return;
    setError('');
    if (!profile) {
      setError('Sign in to scan invoice or receipt images. CSV, Excel, Word, and PDF work right away.');
      return;
    }
    if (!imageConsent) {
      setError('Please confirm AI processing consent before uploading the invoice image.');
      return;
    }

    setImporting(true);
    try {
      const formData = new FormData();
      formData.append('file', pendingImage);
      formData.append('mode', 'invoice');
      formData.append('consent', 'true');
      const res = await fetch('/api/tools/parse-file', {
        method: 'POST',
        body: formData,
      });
      const data = (await res.json().catch(() => null)) as {
        csvText?: string;
        text?: string;
        filename?: string;
        error?: string;
      } | null;
      const extractedCsv = data?.csvText?.trim() || data?.text?.trim() || '';
      if (!res.ok || !extractedCsv) {
        setError(data?.error || 'Could not extract line items from that image.');
        return;
      }
      setCsvText(extractedCsv);
      setSourceLabel(data?.filename || pendingImage.name);
      clearPendingImage();
      runAudit(extractedCsv);
    } catch {
      setError('Network error while reading that invoice image.');
    } finally {
      setImporting(false);
    }
  };

  const downloadFindingsCsv = () => {
    if (!result) return;
    const rows = [
      ['Row', 'Kind', 'Severity', 'Vendor', 'Currency', 'Amount', 'Reason'],
      ...result.findings.map((f) => [
        String(f.rowIndex),
        f.kind,
        f.severity,
        f.vendor,
        f.currency,
        f.amount.toFixed(2),
        f.reason,
      ]),
    ];
    const csv = rows
      .map((r) =>
        r
          .map((c) => {
            const safe = /^[=+\-@\t\r]/.test(c) ? `'${c}` : c;
            return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
          })
          .join(',')
      )
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'astras-invoice-audit-findings.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const copyDraft = async () => {
    if (!result) return;
    await navigator.clipboard.writeText(result.claimEmailDraft);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="space-y-6">
      <div className="ent-panel rounded-[26px] p-6 sm:p-8 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-emerald-700 mb-1.5">
              <ShieldCheck className="w-3.5 h-3.5" />
              Private Workspace
            </span>
            <h2 className="text-2xl font-bold text-[#0F172A]">Invoice &amp; Spend Auditor</h2>
            <p className="text-sm text-[#475569] mt-1">
              CSV files stay entirely in your browser. Excel, Word, and PDF files are parsed in
              memory without storage; receipt images use optional consent-gated extraction.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <div
              role="group"
              aria-label="Default currency"
              className="inline-flex rounded-xl border border-slate-900/[0.1] bg-white p-0.5 text-xs font-semibold"
            >
              {(['INR', 'USD'] as const).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => handleCurrencyChange(code)}
                  className={`px-3 py-1.5 rounded-lg transition-colors ${
                    currency === code
                      ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white'
                      : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  {code === 'INR' ? 'INR ₹' : 'USD $'}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                clearPendingImage();
                setCsvText(SAMPLE_CSV);
                setSourceLabel('Sample Expense Sheet');
                runAudit(SAMPLE_CSV);
              }}
              className="text-xs font-medium px-3.5 py-2 rounded-xl border border-slate-900/[0.1] bg-white text-[#4F46E5] hover:text-[#0F172A] hover:border-cyan-400/40 transition-colors"
            >
              Load Sample Data
            </button>
          </div>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,.xlsx,.docx,.pdf,image/png,image/jpeg,image/webp"
          className="sr-only"
          onChange={(e) => void handleFile(e.target.files?.[0])}
        />

        <button
          type="button"
          disabled={importing}
          onClick={() => fileInputRef.current?.click()}
          className="w-full flex items-center justify-center gap-2 px-4 py-4 rounded-2xl border border-dashed border-slate-900/[0.14] bg-white text-xs font-medium text-[#334155] hover:border-cyan-400/50 transition-colors disabled:opacity-60"
        >
          {importing ? (
            <Loader2 className="w-4 h-4 text-cyan-700 animate-spin" />
          ) : (
            <Upload className="w-4 h-4 text-cyan-700" />
          )}
          <span>
            {importing
              ? 'Reading file...'
              : 'Upload CSV, Excel (.xlsx), Word (.docx), PDF, or Invoice Image'}
          </span>
        </button>

        {pendingImage && (
          <div className="p-4 rounded-2xl border border-slate-900/[0.1] bg-white space-y-3">
            <div className="flex items-center gap-3">
              {pendingImageUrl ? (
                <img
                  src={pendingImageUrl}
                  alt={pendingImage.name}
                  className="w-14 h-14 rounded-xl object-cover border border-slate-900/[0.1] shrink-0"
                />
              ) : (
                <div className="w-14 h-14 rounded-xl bg-[#F3F5FA] border border-slate-900/[0.1] flex items-center justify-center shrink-0">
                  <ImageIcon className="w-6 h-6 text-cyan-700" />
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-[#0F172A] truncate">{pendingImage.name}</p>
                <p className="text-xs text-[#475569]">
                  {(pendingImage.size / 1024).toFixed(0)} KB · Extract invoice rows into CSV and
                  audit immediately
                </p>
              </div>
              <button
                type="button"
                aria-label="Remove image"
                onClick={clearPendingImage}
                className="p-2 rounded-lg text-[#475569] hover:text-rose-700 hover:bg-rose-500/10 transition-colors"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
            <label className="flex items-start gap-2.5 text-xs text-[#334155] cursor-pointer leading-relaxed">
              <input
                type="checkbox"
                checked={imageConsent}
                onChange={(e) => setImageConsent(e.target.checked)}
                className="mt-0.5 rounded border-slate-900/[0.14] bg-[#F3F5FA] text-blue-500"
              />
              <span>
                I agree to secure cloud AI processing to extract line items from this image. Avoid
                uploading personal ID numbers.
              </span>
            </label>
            <button
              type="button"
              disabled={importing || !imageConsent}
              onClick={() => void handleExtractImage()}
              className="aurora-btn px-5 py-2.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-45"
            >
              {importing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              Extract &amp; Audit Image
            </button>
          </div>
        )}

        <textarea
          rows={6}
          placeholder="Or paste CSV rows here (headers such as Date, Vendor, InvoiceNo, Amount)..."
          value={csvText}
          onChange={(e) => {
            setCsvText(e.target.value);
            if (!e.target.value.trim()) setSourceLabel('');
          }}
          className="w-full px-3.5 py-3 rounded-xl bg-white border border-slate-900/[0.1] text-xs font-mono text-[#0F172A] placeholder-[#64748B]/60 focus:outline-none focus:border-[#3B82F6]"
        />

        {error && (
          <div
            role="alert"
            className="p-3 rounded-xl border border-amber-500/35 bg-amber-500/10 text-amber-700 text-xs flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => runAudit(csvText)}
            disabled={!csvText.trim() || importing}
            className="aurora-btn px-6 py-3 rounded-xl text-sm font-semibold disabled:opacity-45"
          >
            Run Audit
          </button>
          {sourceLabel && (
            <span className="text-xs text-[#475569] truncate max-w-xs">
              Source: <span className="text-[#334155] font-medium">{sourceLabel}</span>
            </span>
          )}
        </div>
      </div>

      {result && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: 'Rows Scanned', value: String(result.rowCount), accent: 'text-[#0F172A]' },
              {
                label: 'Total Spend',
                value: formatAmount(result.totalAmount, result.currency),
                accent: 'text-cyan-700',
              },
              {
                label: 'Flagged Amount',
                value: formatAmount(result.flaggedAmount, result.currency),
                accent: 'text-amber-700',
              },
              {
                label: 'Duplicates / Spikes',
                value: `${result.duplicateCount} / ${result.spikeCount}`,
                accent: 'text-rose-700',
              },
            ].map((card) => (
              <div
                key={card.label}
                className="rounded-2xl border border-slate-900/[0.08] bg-[#F3F5FA] p-4"
              >
                <p className="text-[11px] text-[#475569]">{card.label}</p>
                <p className={`text-xl font-bold mt-1 ${card.accent}`}>{card.value}</p>
              </div>
            ))}
          </div>

          <div className="rounded-[26px] border border-slate-900/[0.1] bg-[#F3F5FA] p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-lg font-bold text-[#0F172A] flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-700" />
                Flagged Findings ({result.findings.length})
              </h3>
              {result.findings.length > 0 && (
                <button
                  type="button"
                  onClick={downloadFindingsCsv}
                  className="px-3 py-1.5 rounded-xl border border-slate-900/[0.1] bg-white text-xs font-medium text-[#334155] hover:text-[#0F172A] inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export Findings CSV
                </button>
              )}
            </div>

            {result.findings.length === 0 ? (
              <p className="text-sm text-emerald-700">
                No duplicate charges or price spikes were detected.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-900/[0.08] text-[#475569]">
                      <th className="py-2 pr-3">Row</th>
                      <th className="py-2 pr-3">Type</th>
                      <th className="py-2 pr-3">Vendor</th>
                      <th className="py-2 pr-3">Amount</th>
                      <th className="py-2">Reason</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-900/[0.08] text-[#334155]">
                    {result.findings.map((f, idx) => (
                      <tr key={`${f.rowIndex}-${f.kind}-${idx}`}>
                        <td className="py-2.5 pr-3 font-mono">{f.rowIndex}</td>
                        <td className="py-2.5 pr-3 uppercase text-[10px] font-semibold text-amber-700">
                          {f.kind.replace('_', ' ')}
                        </td>
                        <td className="py-2.5 pr-3 font-medium">{f.vendor}</td>
                        <td className="py-2.5 pr-3 font-mono">
                          {f.currency} {f.amount.toFixed(2)}
                        </td>
                        <td className="py-2.5 text-[#334155]">{f.reason}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="rounded-[26px] border border-slate-900/[0.1] bg-[#F3F5FA] p-6 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-[#0F172A]">Billing Inquiry Email Draft</h3>
              <button
                type="button"
                onClick={() => void copyDraft()}
                className="px-3 py-1.5 rounded-xl border border-slate-900/[0.1] bg-white text-xs font-medium text-[#334155] hover:text-[#0F172A] inline-flex items-center gap-1.5"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied' : 'Copy Draft'}
              </button>
            </div>
            <pre className="p-4 rounded-xl bg-white border border-slate-900/[0.08] text-xs text-[#334155] whitespace-pre-wrap font-sans leading-relaxed">
              {result.claimEmailDraft}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}
