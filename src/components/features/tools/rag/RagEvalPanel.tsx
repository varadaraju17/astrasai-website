'use client';

import React, { useMemo, useState } from 'react';
import { CheckCircle2, Play, Plus, ShieldAlert, ShieldCheck, Trash2 } from 'lucide-react';
import { runGoldenEvaluation, type GoldenEvalCase } from '@/lib/agent/rag/evalRunner';
import { DEFAULT_EVAL_CASES, loadRagEvalCases, saveRagEvalCases } from '@/lib/agent/rag/localStore';
import { redactPiiText, scanForPromptInjection } from '@/lib/agent/rag/piiGuard';
import type { RagChunk } from '@/lib/agent/skills/ragEngine';

interface RagEvalPanelProps {
  chunks: RagChunk[];
  cases?: GoldenEvalCase[];
  onCasesChange?: (next: GoldenEvalCase[]) => void;
}

export default function RagEvalPanel({
  chunks,
  cases: externalCases,
  onCasesChange,
}: RagEvalPanelProps) {
  const [internalCases, setInternalCases] = useState<GoldenEvalCase[]>(() =>
    typeof window !== 'undefined' ? loadRagEvalCases() : [...DEFAULT_EVAL_CASES]
  );
  const cases = externalCases ?? internalCases;
  const updateCases = (updater: (prev: GoldenEvalCase[]) => GoldenEvalCase[]) => {
    const next = updater(cases);
    if (onCasesChange) {
      onCasesChange(next);
    } else {
      setInternalCases(next);
      saveRagEvalCases(next);
    }
  };
  const [qDraft, setQDraft] = useState('');
  const [termsDraft, setTermsDraft] = useState('');
  const [report, setReport] = useState<ReturnType<typeof runGoldenEvaluation> | null>(null);

  const securityScan = useMemo(() => {
    const combined = chunks.map((c) => c.text).join('\n');
    const pii = redactPiiText(combined);
    const injection = scanForPromptInjection(combined);
    return { pii, injection };
  }, [chunks]);

  const addCase = () => {
    if (!qDraft.trim()) return;
    updateCases((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        question: qDraft.trim(),
        expectedTerms: termsDraft
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
      },
    ]);
    setQDraft('');
    setTermsDraft('');
  };

  return (
    <div className="p-5 space-y-5 bg-white dark:bg-[#0B232E] min-h-[540px]">
      {/* Live Document Security Audit */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 dark:border-white/10 dark:bg-[#0F2D3A] space-y-1">
          <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-cyan-700 dark:text-[#67E8F9] inline-flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5" />
            PII Pre-Scan
          </p>
          <p className="text-sm font-bold text-[#0F172A] dark:text-[#ECF6F9]">
            {securityScan.pii.redactionCount === 0
              ? 'Clean (0 secrets / PII)'
              : `${securityScan.pii.redactionCount} sensitive pattern(s) auto-masked`}
          </p>
          {securityScan.pii.categories.length > 0 && (
            <p className="text-[10px] font-mono text-amber-700 dark:text-amber-300">
              {securityScan.pii.categories.join(', ')}
            </p>
          )}
        </div>

        <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 dark:border-white/10 dark:bg-[#0F2D3A] space-y-1">
          <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-1.5">
            {securityScan.injection.safe ? (
              <ShieldCheck className="w-3.5 h-3.5" />
            ) : (
              <ShieldAlert className="w-3.5 h-3.5 text-amber-700 dark:text-amber-300" />
            )}
            Prompt-Injection Firewall
          </p>
          <p className="text-sm font-bold text-[#0F172A] dark:text-[#ECF6F9]">
            {securityScan.injection.safe
              ? 'Passed (No overrides)'
              : `${securityScan.injection.flags.length} flag(s) detected`}
          </p>
          {!securityScan.injection.safe && (
            <p className="text-[10px] font-mono text-amber-700 dark:text-amber-300">
              {securityScan.injection.flags.join(', ')}
            </p>
          )}
        </div>
      </div>

      {/* Golden QA Cases */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[#0F172A] dark:text-[#ECF6F9]">
              Golden QA Regression Suite
            </h3>
            <p className="text-[11px] text-[#475569] dark:text-[#9CBCC7]">
              Verify Hit Rate@5, Recall, MRR, and nDCG@5 before deploying to clients.
            </p>
          </div>
          <button
            type="button"
            disabled={chunks.length === 0 || cases.length === 0}
            onClick={() => setReport(runGoldenEvaluation(chunks, cases, 5))}
            className="px-3.5 py-1.5 rounded-lg bg-[#07212B] hover:bg-[#0A3140] text-white dark:bg-[#22D3EE] dark:text-[#06161D] dark:hover:bg-[#67E8F9] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-40 transition-colors"
          >
            <Play className="w-3 h-3" />
            Run Eval
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-2">
          <input
            id="rag-eval-question"
            name="rag-eval-question"
            type="text"
            placeholder="Test question..."
            value={qDraft}
            onChange={(e) => setQDraft(e.target.value)}
            className="ent-input px-3 py-2 rounded-xl text-xs text-[#0F172A] dark:text-[#ECF6F9]"
          />
          <input
            id="rag-eval-terms"
            name="rag-eval-terms"
            type="text"
            placeholder="Expected keywords (comma separated)"
            value={termsDraft}
            onChange={(e) => setTermsDraft(e.target.value)}
            className="ent-input px-3 py-2 rounded-xl text-xs text-[#0F172A] dark:text-[#ECF6F9]"
          />
          <button
            type="button"
            onClick={addCase}
            className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 dark:border-white/10 dark:bg-[#102F3D] text-xs font-semibold text-cyan-800 dark:text-[#67E8F9] inline-flex items-center justify-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            Add
          </button>
        </div>

        <div className="space-y-1.5">
          {cases.map((tc) => (
            <div
              key={tc.id}
              className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 dark:border-white/10 dark:bg-[#0F2D3A] text-xs"
            >
              <div className="min-w-0 flex-1">
                <p className="text-[#0F172A] dark:text-[#ECF6F9] truncate">{tc.question}</p>
                {tc.expectedTerms.length > 0 ? (
                  <p className="text-[10px] font-mono text-[#475569] dark:text-[#9CBCC7]">
                    Expect: {tc.expectedTerms.join(', ')}
                  </p>
                ) : (
                  <p className="text-[10px] font-mono text-amber-700 dark:text-amber-300">
                    No expected keywords (will be skipped in scoring)
                  </p>
                )}
              </div>
              <button
                type="button"
                aria-label={`Delete test case ${tc.question}`}
                onClick={() => updateCases((prev) => prev.filter((c) => c.id !== tc.id))}
                className="p-1 text-[#475569] hover:text-rose-700 dark:text-[#9CBCC7] dark:hover:text-rose-300"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>

      {report && (
        <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-white/10">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            {[
              {
                label: 'Hit Rate@5',
                value: `${report.hitRatePercent}%`,
                color: 'text-emerald-700 dark:text-emerald-300',
              },
              {
                label: 'Avg Recall',
                value: `${report.avgRecallPercent}%`,
                color: 'text-cyan-700 dark:text-[#67E8F9]',
              },
              {
                label: 'MRR',
                value: report.mrr.toFixed(2),
                color: 'text-cyan-700 dark:text-[#67E8F9]',
              },
              {
                label: 'nDCG@5',
                value: report.avgNdcgAtK.toFixed(2),
                color: 'text-cyan-700 dark:text-[#67E8F9]',
              },
              {
                label: 'Scored Passed',
                value: `${report.hits}/${report.scoredCases}${report.skippedCases > 0 ? ` (${report.skippedCases} skip)` : ''}`,
                color: 'text-[#0F172A] dark:text-[#ECF6F9]',
              },
            ].map((stat) => (
              <div
                key={stat.label}
                className="p-3 rounded-xl border border-slate-200 bg-slate-50 dark:border-white/10 dark:bg-[#0F2D3A]"
              >
                <p className="text-[10px] text-[#475569] dark:text-[#9CBCC7]">{stat.label}</p>
                <p className={`text-base font-bold mt-0.5 tabular-nums ${stat.color}`}>
                  {stat.value}
                </p>
              </div>
            ))}
          </div>
          <div className="space-y-1.5">
            {report.outcomes.map((o) => (
              <div
                key={o.id}
                className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 dark:border-white/10 dark:bg-[#0F2D3A] flex items-center justify-between gap-2 text-xs"
              >
                <span className="truncate text-[#1E293B] dark:text-[#ECF6F9] flex items-center gap-1.5">
                  <CheckCircle2
                    className={`w-3.5 h-3.5 shrink-0 ${
                      o.skipped
                        ? 'text-slate-400 dark:text-[#7FA0AD]'
                        : o.hit
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-amber-600 dark:text-amber-400'
                    }`}
                  />
                  {o.question}
                </span>
                <span className="font-mono text-[10px] text-cyan-700 dark:text-[#67E8F9] shrink-0">
                  {o.skipped
                    ? 'Skipped (no expected terms)'
                    : `${o.topSourceLabel} · ${o.recallScore}%`}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
