'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, CheckCircle2, Circle, Download, Lock } from 'lucide-react';
import {
  computeDpdpReadiness,
  DPDP_READINESS_QUESTIONS,
  exportReadinessMarkdown,
} from '@/lib/shield/dpdpReadiness';

export default function DpdpReadinessClient() {
  const [answers, setAnswers] = useState<Record<string, boolean>>({});
  const report = useMemo(() => computeDpdpReadiness(answers), [answers]);

  const toggle = (id: string) => {
    setAnswers((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleDownload = () => {
    const md = exportReadinessMarkdown(report);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'dpdp-readiness-self-check.md';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const bandColor =
    report.band === 'strong'
      ? 'text-emerald-700 dark:text-emerald-300'
      : report.band === 'moderate'
        ? 'text-cyan-700 dark:text-[#67E8F9]'
        : 'text-amber-800 dark:text-amber-300';

  return (
    <div className="space-y-5">
      <div className="p-3.5 rounded-2xl border border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-400/30 dark:bg-amber-500/15 dark:text-amber-200 text-xs flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-2">
          <Lock className="w-3.5 h-3.5 shrink-0" />
          {report.disclaimer}
        </span>
        <span className="font-mono font-semibold">100% browser-local</span>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-slate-200 bg-white dark:border-white/10 dark:bg-[#0B232E] p-5">
          <p className="text-[11px] font-mono uppercase tracking-[0.1em] text-slate-500 dark:text-[#8FB0BC]">
            Readiness Score
          </p>
          <p className={`text-3xl font-bold mt-1 tabular-nums ${bandColor}`}>{report.score}%</p>
          <p className="text-xs text-[#475569] dark:text-[#9CBCC7] mt-1">
            {report.answeredYes} of {report.totalQuestions} controls checked
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white dark:border-white/10 dark:bg-[#0B232E] p-5">
          <p className="text-[11px] font-mono uppercase tracking-[0.1em] text-slate-500 dark:text-[#8FB0BC]">
            Critical Gaps
          </p>
          <p className="text-3xl font-bold text-[#07212B] dark:text-[#ECF6F9] mt-1 tabular-nums">
            {report.criticalGaps.length}
          </p>
          <p className="text-xs text-[#475569] dark:text-[#9CBCC7] mt-1">
            Notice, AI egress, 72h breach &amp; erasure
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white dark:border-white/10 dark:bg-[#0B232E] p-5">
          <p className="text-[11px] font-mono uppercase tracking-[0.1em] text-slate-500 dark:text-[#8FB0BC]">
            Phase 3 Countdown
          </p>
          <p className="text-3xl font-bold text-cyan-700 dark:text-[#67E8F9] mt-1 tabular-nums">
            {report.daysUntilPhase3}d
          </p>
          <p className="text-xs text-[#475569] dark:text-[#9CBCC7] mt-1">
            Until May 13, 2027 deadline
          </p>
        </div>
      </div>

      {/* Interactive Checklist */}
      <div className="space-y-2.5">
        {DPDP_READINESS_QUESTIONS.map((q) => {
          const checked = Boolean(answers[q.id]);
          return (
            <div
              key={q.id}
              className="rounded-2xl border border-slate-200 bg-white dark:border-white/10 dark:bg-[#0B232E] p-4 flex flex-wrap sm:flex-nowrap items-start justify-between gap-3"
            >
              <button
                type="button"
                aria-pressed={checked}
                onClick={() => toggle(q.id)}
                className="flex items-start gap-3 text-left flex-1 min-w-0"
              >
                {checked ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-300 shrink-0 mt-0.5" />
                ) : (
                  <Circle className="w-5 h-5 text-slate-400 dark:text-[#7FA0AD] shrink-0 mt-0.5" />
                )}
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[10px] font-mono font-semibold uppercase tracking-[0.08em] text-cyan-700 dark:text-[#67E8F9]">
                      {q.rule}
                    </span>
                    {q.critical && (
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-full border border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-400/30 dark:bg-rose-500/15 dark:text-rose-200">
                        Critical
                      </span>
                    )}
                  </div>
                  <p className="text-sm font-semibold text-[#07212B] dark:text-[#ECF6F9]">
                    {q.question}
                  </p>
                  <p className="text-xs text-[#475569] dark:text-[#9CBCC7]">{q.detail}</p>
                </div>
              </button>
              <Link
                href={q.remediationHref}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-cyan-700 dark:text-[#67E8F9] hover:underline shrink-0 pt-0.5"
              >
                {q.remediationLabel}
                <ArrowRight className="w-3 h-3" />
              </Link>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={handleDownload}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#07212B] text-white dark:bg-[#22D3EE] dark:text-[#06161D] text-sm font-semibold"
        >
          <Download className="w-4 h-4" />
          Export Markdown Checklist
        </button>
        <Link
          href="/tools/pii-detector"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-slate-200 bg-white text-[#07212B] dark:border-white/15 dark:bg-[#0B232E] dark:text-[#ECF6F9] text-sm font-semibold"
        >
          Open Local PII &amp; File Redactor
        </Link>
      </div>
    </div>
  );
}
