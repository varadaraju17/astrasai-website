'use client';

import React, { useState } from 'react';
import {
  Check,
  CheckCircle2,
  Circle,
  Clock,
  Copy,
  Download,
  ShieldAlert,
  Table2,
} from 'lucide-react';
import type { A2UiBlock } from '@/lib/ai/a2uiParser';

function downloadText(content: string, filename: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function escapeCsvCell(value: string): string {
  if (/[",\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}

export default function A2UiArtifactCard({ block }: { block: A2UiBlock }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard blocked
    }
  };

  if (block.kind === 'table') {
    const csv = [
      block.headers.map(escapeCsvCell).join(','),
      ...block.rows.map((r) => r.map(escapeCsvCell).join(',')),
    ].join('\n');
    return (
      <div className="my-2.5 rounded-2xl border border-slate-200 bg-white dark:border-white/10 dark:bg-[#0B232E] overflow-hidden">
        <div className="px-3.5 py-2 border-b border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#081E27] flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#07212B] dark:text-[#ECF6F9]">
            <Table2 className="w-3.5 h-3.5 text-cyan-700 dark:text-[#67E8F9]" />
            {block.title}
          </span>
          <button
            type="button"
            onClick={() => downloadText(csv, 'astras-table.csv', 'text/csv;charset=utf-8')}
            className="inline-flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded-lg border border-slate-200 bg-white dark:border-white/10 dark:bg-[#0F2D3A] text-slate-700 dark:text-[#CBE0E7]"
          >
            <Download className="w-3 h-3" />
            CSV
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="border-b border-slate-200 dark:border-white/10 text-[#475569] dark:text-[#9CBCC7]">
                {block.headers.map((h, i) => (
                  <th key={i} className="px-3 py-2 font-semibold whitespace-nowrap">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, rIdx) => (
                <tr
                  key={rIdx}
                  className="border-b last:border-b-0 border-slate-100 dark:border-white/5 text-[#07212B] dark:text-[#ECF6F9]"
                >
                  {row.map((cell, cIdx) => (
                    <td key={cIdx} className="px-3 py-2">
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (block.kind === 'approval') {
    const tone =
      block.risk === 'high'
        ? 'border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-400/35 dark:bg-rose-500/15 dark:text-rose-200'
        : block.risk === 'low'
          ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-400/35 dark:bg-emerald-500/15 dark:text-emerald-200'
          : 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-400/35 dark:bg-amber-500/15 dark:text-amber-200';
    return (
      <div className={`my-2.5 rounded-2xl border p-4 space-y-1.5 ${tone}`}>
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            {block.title}
          </span>
          <span className="text-[10px] font-mono uppercase font-semibold">{block.risk} risk</span>
        </div>
        <p className="text-xs leading-relaxed">{block.summary}</p>
        <p className="text-[10px] font-mono opacity-80">
          Informational card only — explicit authorization required in the approvals console.
        </p>
      </div>
    );
  }

  if (block.kind === 'steps') {
    return (
      <div className="my-2.5 rounded-2xl border border-slate-200 bg-white dark:border-white/10 dark:bg-[#0B232E] p-3.5 space-y-2">
        <p className="text-xs font-semibold text-[#07212B] dark:text-[#ECF6F9]">{block.title}</p>
        <ul className="space-y-1.5">
          {block.steps.map((s, idx) => (
            <li
              key={idx}
              className="flex items-center gap-2 text-xs text-[#334155] dark:text-[#CBE0E7]"
            >
              {s.status === 'done' ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-300 shrink-0" />
              ) : s.status === 'active' ? (
                <Clock className="w-3.5 h-3.5 text-cyan-600 dark:text-[#67E8F9] shrink-0" />
              ) : (
                <Circle className="w-3.5 h-3.5 text-slate-400 dark:text-[#7FA0AD] shrink-0" />
              )}
              <span>{s.label}</span>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  const ext =
    block.format === 'json'
      ? 'json'
      : block.format === 'csv'
        ? 'csv'
        : block.format === 'markdown'
          ? 'md'
          : 'txt';
  return (
    <div className="my-2.5 rounded-2xl border border-slate-200 bg-white dark:border-white/10 dark:bg-[#0B232E] overflow-hidden">
      <div className="px-3.5 py-2 border-b border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#081E27] flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-[#07212B] dark:text-[#ECF6F9] truncate">
          {block.title}{' '}
          <span className="text-[10px] font-mono text-slate-500 dark:text-[#8FB0BC]">.{ext}</span>
        </span>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => void handleCopy(block.content)}
            className="inline-flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded-lg border border-slate-200 bg-white dark:border-white/10 dark:bg-[#0F2D3A] text-slate-700 dark:text-[#CBE0E7]"
          >
            {copied ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
          <button
            type="button"
            onClick={() =>
              downloadText(
                block.content,
                `astras-artifact.${ext}`,
                block.format === 'json' ? 'application/json' : 'text/plain;charset=utf-8'
              )
            }
            className="inline-flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded-lg border border-slate-200 bg-white dark:border-white/10 dark:bg-[#0F2D3A] text-slate-700 dark:text-[#CBE0E7]"
          >
            <Download className="w-3 h-3" />
            Save
          </button>
        </div>
      </div>
      <pre className="p-3.5 text-xs font-mono text-[#07212B] dark:text-[#ECF6F9] whitespace-pre-wrap break-words max-h-72 overflow-y-auto">
        {block.content}
      </pre>
    </div>
  );
}
