'use client';

import React, { useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  ShieldCheck,
  Upload,
} from 'lucide-react';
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
  const [csvText, setCsvText] = useState('');
  const [error, setError] = useState('');
  const [result, setResult] = useState<InvoiceAuditResult | null>(null);
  const [copied, setCopied] = useState(false);

  const runAudit = (source: string) => {
    setError('');
    const extracted = extractLineItemsFromCsv(source);
    if (extracted.error) {
      setResult(null);
      setError(extracted.error);
      return;
    }
    setResult(auditInvoiceLineItems(extracted.items));
  };

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setError('Please upload a CSV file up to 2 MB.');
      return;
    }
    const text = await file.text();
    setCsvText(text);
    runAudit(text);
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
      <div className="rounded-[26px] border border-white/[0.1] bg-[#0B101C] p-6 sm:p-8 space-y-5 shadow-[0_24px_80px_rgba(0,0,0,0.45)]">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-emerald-300 mb-1.5">
              <ShieldCheck className="w-3.5 h-3.5" />
              On-Device Privacy
            </span>
            <h2 className="text-2xl font-bold text-[#F5F7FB]">Invoice &amp; Spend Auditor</h2>
            <p className="text-sm text-[#94A3B8] mt-1">
              Runs entirely inside your browser. Financial rows and invoices never leave your
              device and are never stored on our servers.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setCsvText(SAMPLE_CSV);
              runAudit(SAMPLE_CSV);
            }}
            className="text-xs font-medium px-3.5 py-2 rounded-xl border border-white/[0.12] bg-[#05070E] text-[#93C5FD] hover:text-white hover:border-cyan-400/40 transition-colors"
          >
            Load Sample Data
          </button>
        </div>

        <label className="flex items-center justify-center gap-2 px-4 py-4 rounded-2xl border border-dashed border-white/[0.16] bg-[#05070E] text-xs text-[#CBD5E1] hover:border-cyan-400/50 cursor-pointer transition-colors">
          <Upload className="w-4 h-4 text-cyan-300" />
          <span>Upload Expense CSV (up to 2 MB · processed locally)</span>
          <input
            type="file"
            accept=".csv,text/csv"
            className="sr-only"
            onChange={(e) => void handleFile(e.target.files?.[0])}
          />
        </label>

        <textarea
          rows={6}
          placeholder="Or paste CSV rows here (headers such as Date, Vendor, InvoiceNo, Amount)..."
          value={csvText}
          onChange={(e) => setCsvText(e.target.value)}
          className="w-full px-3.5 py-3 rounded-xl bg-[#05070E] border border-white/[0.12] text-xs font-mono text-[#F5F7FB] placeholder-[#94A3B8]/60 focus:outline-none focus:border-[#3B82F6]"
        />

        {error && (
          <p role="alert" className="text-xs text-rose-300">
            {error}
          </p>
        )}

        <button
          type="button"
          onClick={() => runAudit(csvText)}
          disabled={!csvText.trim()}
          className="aurora-btn px-6 py-3 rounded-xl text-sm font-semibold disabled:opacity-45"
        >
          Run Audit
        </button>
      </div>

      {result && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: 'Rows Scanned', value: String(result.rowCount), accent: 'text-[#F5F7FB]' },
              {
                label: 'Total Spend',
                value: `${result.currency} ${result.totalAmount.toLocaleString('en-IN')}`,
                accent: 'text-cyan-300',
              },
              {
                label: 'Flagged Amount',
                value: `${result.currency} ${result.flaggedAmount.toLocaleString('en-IN')}`,
                accent: 'text-amber-300',
              },
              {
                label: 'Duplicates / Spikes',
                value: `${result.duplicateCount} / ${result.spikeCount}`,
                accent: 'text-rose-300',
              },
            ].map((card) => (
              <div
                key={card.label}
                className="rounded-2xl border border-white/[0.08] bg-[#0B101C] p-4"
              >
                <p className="text-[11px] text-[#94A3B8]">{card.label}</p>
                <p className={`text-xl font-bold mt-1 ${card.accent}`}>{card.value}</p>
              </div>
            ))}
          </div>

          <div className="rounded-[26px] border border-white/[0.1] bg-[#0B101C] p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-lg font-bold text-[#F5F7FB] flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-400" />
                Flagged Findings ({result.findings.length})
              </h3>
              {result.findings.length > 0 && (
                <button
                  type="button"
                  onClick={downloadFindingsCsv}
                  className="px-3 py-1.5 rounded-xl border border-white/[0.12] bg-[#05070E] text-xs font-medium text-[#CBD5E1] hover:text-white inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export Findings CSV
                </button>
              )}
            </div>

            {result.findings.length === 0 ? (
              <p className="text-sm text-emerald-300">
                No duplicate charges or price spikes were detected.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-white/[0.08] text-[#94A3B8]">
                      <th className="py-2 pr-3">Row</th>
                      <th className="py-2 pr-3">Type</th>
                      <th className="py-2 pr-3">Vendor</th>
                      <th className="py-2 pr-3">Amount</th>
                      <th className="py-2">Reason</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06] text-[#E2E8F0]">
                    {result.findings.map((f, idx) => (
                      <tr key={`${f.rowIndex}-${f.kind}-${idx}`}>
                        <td className="py-2.5 pr-3 font-mono">{f.rowIndex}</td>
                        <td className="py-2.5 pr-3 uppercase text-[10px] font-semibold text-amber-300">
                          {f.kind.replace('_', ' ')}
                        </td>
                        <td className="py-2.5 pr-3 font-medium">{f.vendor}</td>
                        <td className="py-2.5 pr-3 font-mono">
                          {f.currency} {f.amount.toFixed(2)}
                        </td>
                        <td className="py-2.5 text-[#CBD5E1]">{f.reason}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="rounded-[26px] border border-white/[0.1] bg-[#0B101C] p-6 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-[#F5F7FB]">Billing Inquiry Email Draft</h3>
              <button
                type="button"
                onClick={() => void copyDraft()}
                className="px-3 py-1.5 rounded-xl border border-white/[0.12] bg-[#05070E] text-xs font-medium text-[#CBD5E1] hover:text-white inline-flex items-center gap-1.5"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied' : 'Copy Draft'}
              </button>
            </div>
            <pre className="p-4 rounded-xl bg-[#05070E] border border-white/[0.08] text-xs text-[#CBD5E1] whitespace-pre-wrap font-sans leading-relaxed">
              {result.claimEmailDraft}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}
