'use client';

import React, { useState } from 'react';
import { Gauge, Play } from 'lucide-react';
import { chunkKnowledgeText } from '@/lib/agent/skills/ragEngine';
import { runGoldenEvaluation, type EvalSuiteReport } from '@/lib/agent/rag/evalRunner';

const DEFAULT_CORPUS = `# Pricing
Starter websites start at INR 25,000. Autonomous AI agents connected to CRM start at INR 75,000.

# Refund Policy
Refund requests are reviewed within 7 business days after written approval.

# Security
All server-side secrets remain private. Free-only inference blocks paid fallback by default.`;

const DEFAULT_CASES = JSON.stringify(
  [
    {
      id: 'case-1',
      question: 'How long do refund requests take?',
      expectedTerms: ['refund', '7 business days'],
    },
    {
      id: 'case-2',
      question: 'What is the starting cost of AI agents?',
      expectedTerms: ['75,000', 'CRM'],
    },
    {
      id: 'case-3',
      question: 'Are paid fallback models enabled by default?',
      expectedTerms: ['free-only', 'blocks paid'],
    },
  ],
  null,
  2
);

export function EvaluationStudioView() {
  const [corpus, setCorpus] = useState(DEFAULT_CORPUS);
  const [casesJson, setCasesJson] = useState(DEFAULT_CASES);
  const [report, setReport] = useState<EvalSuiteReport | null>(null);
  const [error, setError] = useState('');

  function handleRun() {
    setError('');
    try {
      const parsed = JSON.parse(casesJson) as Array<{
        id: string;
        question: string;
        expectedTerms: string[];
      }>;
      if (!Array.isArray(parsed)) {
        setError('Golden cases must be a JSON array.');
        return;
      }
      const chunks = chunkKnowledgeText(corpus);
      setReport(runGoldenEvaluation(chunks, parsed, 5));
    } catch {
      setError('Invalid JSON in Golden Dataset.');
    }
  }

  return (
    <div className="space-y-5">
      <section className="space-y-4 rounded-2xl border border-[#07212B]/10 bg-white/80 p-5">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#07212B]">
          <Gauge className="h-4 w-4 text-[#0C7C92]" />
          Deterministic Retrieval Evaluation Runner (0 LLM Tokens)
        </div>
        <label className="block text-xs font-semibold text-[#3A535E]">
          Sample Knowledge Corpus
          <textarea
            value={corpus}
            onChange={(e) => setCorpus(e.target.value)}
            rows={5}
            className="mt-1 w-full rounded-xl border border-[#07212B]/15 bg-white px-3 py-2 font-mono text-xs text-[#07212B]"
          />
        </label>
        <label className="block text-xs font-semibold text-[#3A535E]">
          Golden Test Cases (JSON)
          <textarea
            value={casesJson}
            onChange={(e) => setCasesJson(e.target.value)}
            rows={8}
            className="mt-1 w-full rounded-xl border border-[#07212B]/15 bg-white px-3 py-2 font-mono text-xs text-[#07212B]"
          />
        </label>
        {error && <p className="text-xs text-rose-700">{error}</p>}
        <div className="flex justify-end">
          <button
            type="button"
            onClick={handleRun}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0C7C92] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0A677A]"
          >
            <Play className="h-4 w-4" />
            Run Evaluation Suite
          </button>
        </div>
      </section>

      {report && (
        <>
          <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-2xl border border-[#07212B]/10 bg-white/85 p-4">
              <p className="text-[11px] font-semibold uppercase text-[#4B6470]">Hit Rate@5</p>
              <p className="mt-1 font-display text-2xl font-semibold text-[#0C7C92]">
                {report.hitRatePercent}%
              </p>
            </div>
            <div className="rounded-2xl border border-[#07212B]/10 bg-white/85 p-4">
              <p className="text-[11px] font-semibold uppercase text-[#4B6470]">Avg Recall</p>
              <p className="mt-1 font-display text-2xl font-semibold text-[#07212B]">
                {report.avgRecallPercent}%
              </p>
            </div>
            <div className="rounded-2xl border border-[#07212B]/10 bg-white/85 p-4">
              <p className="text-[11px] font-semibold uppercase text-[#4B6470]">MRR</p>
              <p className="mt-1 font-display text-2xl font-semibold text-[#07212B]">
                {report.mrr}
              </p>
            </div>
            <div className="rounded-2xl border border-[#07212B]/10 bg-white/85 p-4">
              <p className="text-[11px] font-semibold uppercase text-[#4B6470]">nDCG@5</p>
              <p className="mt-1 font-display text-2xl font-semibold text-[#07212B]">
                {report.avgNdcgAtK}
              </p>
            </div>
          </section>

          <section className="rounded-2xl border border-[#07212B]/10 bg-white/85 p-5">
            <h2 className="text-sm font-semibold text-[#07212B]">
              Per-Case Results (Context Precision Avg: {report.avgContextPrecision})
            </h2>
            <ul className="mt-3 space-y-2">
              {report.outcomes.map((o) => (
                <li
                  key={o.id}
                  className="rounded-xl border border-[#07212B]/10 bg-[#F7FAFB] px-3 py-2 text-xs"
                >
                  <div className="flex flex-wrap justify-between gap-2">
                    <span className="font-semibold text-[#07212B]">
                      {o.id}: {o.question}
                    </span>
                    <span
                      className={
                        o.hit ? 'font-semibold text-[#0C7C92]' : 'font-semibold text-rose-700'
                      }
                    >
                      {o.hit ? 'PASS' : 'MISS'} · Recall {o.recallScore}% · RR {o.reciprocalRank} ·
                      nDCG {o.ndcgAtK}
                    </span>
                  </div>
                  {o.missingTerms.length > 0 && (
                    <p className="mt-1 text-rose-700">Missing: {o.missingTerms.join(', ')}</p>
                  )}
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </div>
  );
}
