'use client';

import React, { useMemo, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { ArrowRight, CheckCircle2, Circle, Download, Lock, RotateCcw } from 'lucide-react';
import {
  computeDpdpReadiness,
  DPDP_READINESS_QUESTIONS,
  exportReadinessMarkdown,
} from '@/lib/shield/dpdpReadiness';
import DpdpWebsiteScanner from '@/components/features/shield/DpdpWebsiteScanner';

const STORAGE_KEY = 'astras_dpdp_readiness_v1';

interface StoredReadinessState {
  answers: Record<string, boolean>;
  fromScanIds: Record<string, boolean>;
}

const EMPTY_STATE: StoredReadinessState = { answers: {}, fromScanIds: {} };
let cachedRaw: string | null = null;
let cachedParsed: StoredReadinessState = EMPTY_STATE;
const listeners = new Set<() => void>();

function subscribeReadiness(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) listener();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

function getReadinessSnapshot(): StoredReadinessState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === cachedRaw) return cachedParsed;
    cachedRaw = raw;
    if (!raw) {
      cachedParsed = EMPTY_STATE;
      return cachedParsed;
    }
    const parsed = JSON.parse(raw) as Partial<StoredReadinessState>;
    cachedParsed = {
      answers: parsed.answers && typeof parsed.answers === 'object' ? parsed.answers : {},
      fromScanIds:
        parsed.fromScanIds && typeof parsed.fromScanIds === 'object' ? parsed.fromScanIds : {},
    };
    return cachedParsed;
  } catch {
    return EMPTY_STATE;
  }
}

function getServerSnapshot(): StoredReadinessState {
  return EMPTY_STATE;
}

function writeReadinessState(next: StoredReadinessState): void {
  try {
    const raw = JSON.stringify(next);
    window.localStorage.setItem(STORAGE_KEY, raw);
    cachedRaw = raw;
    cachedParsed = next;
  } catch {
    cachedParsed = next;
  }
  listeners.forEach((fn) => fn());
}

export default function DpdpReadinessClient() {
  const { answers, fromScanIds } = useSyncExternalStore(
    subscribeReadiness,
    getReadinessSnapshot,
    getServerSnapshot
  );

  const report = useMemo(() => computeDpdpReadiness(answers), [answers]);

  const toggle = (id: string) => {
    const nextAnswers = { ...answers, [id]: !answers[id] };
    const nextFromScan = { ...fromScanIds };
    delete nextFromScan[id];
    writeReadinessState({ answers: nextAnswers, fromScanIds: nextFromScan });
  };

  const applySuggestions = (suggestions: Record<string, boolean>) => {
    const nextAnswers = { ...answers, ...suggestions };
    const nextFromScan = { ...fromScanIds };
    for (const [id, val] of Object.entries(suggestions)) {
      if (val) nextFromScan[id] = true;
    }
    writeReadinessState({ answers: nextAnswers, fromScanIds: nextFromScan });
  };

  const resetChecklist = () => {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage errors.
    }
    cachedRaw = null;
    cachedParsed = EMPTY_STATE;
    listeners.forEach((fn) => fn());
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

  const barColor =
    report.band === 'strong'
      ? 'bg-emerald-600 dark:bg-emerald-400'
      : report.band === 'moderate'
        ? 'bg-cyan-600 dark:bg-[#22D3EE]'
        : 'bg-amber-500 dark:bg-amber-400';

  const hasAnyChecked = report.answeredYes > 0;

  return (
    <div className="space-y-5">
      <div className="p-3.5 rounded-2xl border border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-400/30 dark:bg-amber-500/15 dark:text-amber-200 text-xs flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-2">
          <Lock className="w-3.5 h-3.5 shrink-0" />
          {report.disclaimer}
        </span>
        <span className="font-mono font-semibold">Saved locally in browser</span>
      </div>

      <DpdpWebsiteScanner currentAnswers={answers} onApplySuggestions={applySuggestions} />

      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-slate-200 bg-white dark:border-white/10 dark:bg-[#0B232E] p-5">
          <p className="text-[11px] font-mono uppercase tracking-[0.1em] text-slate-500 dark:text-[#8FB0BC]">
            Readiness Score
          </p>
          <p className={`text-3xl font-bold mt-1 tabular-nums ${bandColor}`}>{report.score}%</p>
          <div
            className="mt-2.5 h-1.5 w-full rounded-full bg-slate-100 dark:bg-[#071A23] overflow-hidden"
            role="progressbar"
            aria-valuenow={report.score}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="DPDP readiness score"
          >
            <div
              className={`h-full rounded-full transition-all duration-300 ${barColor}`}
              style={{ width: `${report.score}%` }}
            />
          </div>
          <p className="text-xs text-[#475569] dark:text-[#9CBCC7] mt-1.5">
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

      {/* Checklist Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <p className="text-xs text-[#475569] dark:text-[#9CBCC7]">
          Check each control your team has implemented (saved in this browser only).
        </p>
        {hasAnyChecked && (
          <button
            type="button"
            onClick={resetChecklist}
            className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 hover:text-rose-700 dark:text-[#9CBCC7] dark:hover:text-rose-300 transition-colors"
          >
            <RotateCcw className="w-3 h-3" />
            Reset Checklist
          </button>
        )}
      </div>

      {/* Interactive Checklist */}
      <div className="space-y-2.5">
        {DPDP_READINESS_QUESTIONS.map((q) => {
          const checked = Boolean(answers[q.id]);
          const isFromScan = Boolean(fromScanIds[q.id]) && checked;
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
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-full border border-slate-200 bg-slate-50 text-slate-600 dark:border-white/10 dark:bg-[#071A23] dark:text-[#9CBCC7]">
                      +{q.weight}%
                    </span>
                    {q.critical && (
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-full border border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-400/30 dark:bg-rose-500/15 dark:text-rose-200">
                        Critical
                      </span>
                    )}
                    {isFromScan && (
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-full border border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:text-emerald-200">
                        From scan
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
