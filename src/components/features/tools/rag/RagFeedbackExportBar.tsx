'use client';

import React, { useState } from 'react';
import { Check, ClipboardList, Download, Loader2 } from 'lucide-react';
import type { DocDocument } from '@/lib/agent/types';

export interface RagExportMessage {
  role: 'user' | 'assistant';
  content: string;
  badge?: string;
  feedback?: 'up' | 'down';
  lowConfidence?: boolean;
}

interface RagFeedbackExportBarProps {
  messages: RagExportMessage[];
  sourceNames: string[];
  onError: (msg: string) => void;
}

export default function RagFeedbackExportBar({
  messages,
  sourceNames,
  onError,
}: RagFeedbackExportBarProps) {
  const [exporting, setExporting] = useState<'pdf' | 'docx' | 'md' | null>(null);
  const [copiedGap, setCopiedGap] = useState(false);

  const gapCount = messages.filter(
    (m) => m.role === 'assistant' && (m.feedback === 'down' || m.lowConfidence)
  ).length;

  const buildDocPayload = (): DocDocument => {
    const sections: DocDocument['sections'] = [
      {
        heading: 'Knowledge Sources',
        paragraphs: [
          sourceNames.length > 0
            ? `Answers in this transcript were grounded against ${sourceNames.length} loaded document(s).`
            : 'Session exported from Astras AI RAG Sandbox.',
        ],
        bullets: sourceNames.slice(0, 12),
      },
    ];

    for (let i = 0; i < messages.length; i++) {
      const m = messages[i];
      if (m.role !== 'user') continue;
      const reply = messages[i + 1]?.role === 'assistant' ? messages[i + 1] : undefined;
      sections.push({
        heading: `Q: ${m.content.slice(0, 80)}`,
        paragraphs: reply ? [reply.content.replace(/\*\*/g, '')] : ['(No answer recorded)'],
        bullets: reply
          ? [
              `Mode: ${reply.badge || 'Grounded Answer'}`,
              ...(reply.feedback
                ? [`Feedback: ${reply.feedback === 'up' ? 'Helpful' : 'Needs improvement'}`]
                : []),
            ]
          : [],
      });
    }

    return {
      title: 'RAG Knowledge Session Report',
      subtitle: `${messages.filter((m) => m.role === 'user').length} questions · Exported from Astras AI`,
      sections,
    };
  };

  const handleExport = async (format: 'pdf' | 'docx' | 'md') => {
    if (messages.length === 0 || exporting) return;
    onError('');
    setExporting(format);
    try {
      const res = await fetch('/api/tools/doc-export', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ format, document: buildDocPayload() }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as { error?: string } | null;
        onError(data?.error || 'Could not export the chat report right now.');
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `astras-rag-report.${format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      onError('Network error while exporting the report.');
    } finally {
      setExporting(null);
    }
  };

  const copyGapReport = async () => {
    const gaps: string[] = [];
    for (let i = 0; i < messages.length; i++) {
      const m = messages[i];
      if (m.role === 'assistant' && (m.feedback === 'down' || m.lowConfidence)) {
        const q = messages[i - 1]?.role === 'user' ? messages[i - 1].content : '(Unknown question)';
        gaps.push(`- ${q} [${m.feedback === 'down' ? 'Rated unhelpful' : 'Low confidence'}]`);
      }
    }
    const text =
      gaps.length > 0
        ? `RAG Knowledge Gap Report\n\n${gaps.join('\n')}`
        : 'RAG Knowledge Gap Report: All answered questions were rated helpful or matched cleanly.';
    await navigator.clipboard.writeText(text);
    setCopiedGap(true);
    window.setTimeout(() => setCopiedGap(false), 1800);
  };

  if (messages.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 border-b border-slate-200 bg-slate-50/70 dark:border-white/10 dark:bg-[#081E27]/60 shrink-0">
      <div className="flex items-center gap-1.5">
        {(['pdf', 'docx', 'md'] as const).map((fmt) => (
          <button
            key={fmt}
            type="button"
            disabled={exporting !== null}
            onClick={() => void handleExport(fmt)}
            className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:border-cyan-400/50 text-[10px] font-semibold uppercase text-[#385763] hover:text-[#07212B] dark:border-white/10 dark:bg-[#0F2D3A] dark:text-[#CBE0E7] dark:hover:border-[#22D3EE]/45 dark:hover:text-[#ECF6F9] inline-flex items-center gap-1 transition-colors disabled:opacity-50"
          >
            {exporting === fmt ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : (
              <Download className="w-3 h-3 text-cyan-700 dark:text-[#67E8F9]" />
            )}
            {fmt}
          </button>
        ))}
      </div>
      <button
        type="button"
        onClick={() => void copyGapReport()}
        className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:border-amber-300 text-[10px] font-medium text-[#385763] hover:text-[#07212B] dark:border-white/10 dark:bg-[#0F2D3A] dark:text-[#CBE0E7] dark:hover:border-amber-400/45 dark:hover:text-[#ECF6F9] inline-flex items-center gap-1.5 transition-colors"
      >
        {copiedGap ? (
          <Check className="w-3 h-3 text-emerald-700 dark:text-emerald-300" />
        ) : (
          <ClipboardList className="w-3 h-3 text-amber-700 dark:text-amber-300" />
        )}
        {copiedGap ? 'Copied' : `Gap Report (${gapCount})`}
      </button>
    </div>
  );
}
