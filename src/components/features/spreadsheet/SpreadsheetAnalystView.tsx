'use client';

import { useMemo, useState } from 'react';
import { Download, FileSpreadsheet } from 'lucide-react';
import { analyzeSpreadsheet } from '@/lib/v51/spreadsheetAnalyst';

const SAMPLE_CSV = `Invoice,Client,Amount,DueDate,Status
INV-101,Acme Retail,12500,2026-11-10,Overdue
INV-102,Veda Foods,8400,2026-12-15,Paid
INV-103,Nova Clinics,15200,2026-12-01,Pending
INV-101,Acme Retail,12500,2026-11-10,Overdue`;

export function SpreadsheetAnalystView() {
  const [csv, setCsv] = useState(SAMPLE_CSV);
  const analysis = useMemo(() => analyzeSpreadsheet(csv), [csv]);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCsv(await file.text());
  };

  const handleDownload = () => {
    const blob = new Blob([analysis.markdownSummary], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'spreadsheet-analysis.md';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          { label: 'Rows', value: analysis.rowCount },
          { label: 'Columns', value: analysis.columnCount },
          { label: 'Duplicate rows', value: analysis.duplicateRowIndices.length },
          { label: 'Overdue rows', value: analysis.overdueRowIndices.length },
        ].map((s) => (
          <div key={s.label} className="rounded-2xl border border-[#07212B]/10 bg-white/80 p-4">
            <p className="text-xs text-[#4A6B78]">{s.label}</p>
            <p className="mt-1 text-2xl font-bold text-[#07212B]">{s.value}</p>
          </div>
        ))}
      </div>

      <div className="rounded-2xl border border-[#07212B]/10 bg-white/80 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#07212B]">
            <FileSpreadsheet className="h-4 w-4 text-[#0C7C92]" aria-hidden="true" />
            CSV input (0 LLM tokens — deterministic math)
          </div>
          <div className="flex items-center gap-2">
            <label className="cursor-pointer rounded-xl border border-[#07212B]/15 bg-white px-3 py-1.5 text-xs font-semibold text-[#07212B]">
              Upload .csv
              <input type="file" accept=".csv,text/csv" onChange={handleFile} className="hidden" />
            </label>
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0C7C92] px-3 py-1.5 text-xs font-semibold text-white"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Export report
            </button>
          </div>
        </div>
        <textarea
          rows={6}
          value={csv}
          onChange={(e) => setCsv(e.target.value)}
          className="mt-3 w-full rounded-xl border border-[#07212B]/15 p-3 font-mono text-xs text-[#07212B]"
        />
      </div>

      <div className="rounded-2xl border border-[#07212B]/10 bg-white/80 p-5">
        <h2 className="text-sm font-semibold text-[#07212B]">Column statistics</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {analysis.columns.map((col) => (
            <div key={col.name} className="rounded-xl bg-[#EDF4F6] p-3 text-xs">
              <p className="font-semibold text-[#07212B]">
                {col.name} <span className="font-normal text-[#4A6B78]">({col.type})</span>
              </p>
              {col.numeric ? (
                <p className="mt-1 text-[#07212B]">
                  Sum: <strong>{col.numeric.sum}</strong> · Avg: <strong>{col.numeric.avg}</strong>
                  <br />
                  Min: {col.numeric.min} · Max: {col.numeric.max}
                </p>
              ) : (
                <p className="mt-1 text-[#4A6B78]">{col.nonEmptyCount} populated values</p>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
