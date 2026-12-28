'use client';

import React, { useState } from 'react';
import { Gauge, Play } from 'lucide-react';
import { useAuth } from '@/components/features/auth/AuthContext';
import { chunkKnowledgeText } from '@/lib/agent/skills/ragEngine';
import { runGoldenEvaluation, type EvalSuiteReport } from '@/lib/agent/rag/evalRunner';

interface EvalApiResponse {
  tokensUsed?: number;
  ragReport?: EvalSuiteReport;
  evaluatedAt?: string;
  error?: string;
}

function formatEvalHttpError(
  status: number,
  serverError?: string,
  retryAfter?: string | null
): string {
  if (serverError) {
    return status === 429 && retryAfter
      ? `${serverError} (Retry after ${retryAfter}s.)`
      : serverError;
  }
  if (status === 401) {
    return 'Authentication required (HTTP 401). Please sign in to run server-side evaluations.';
  }
  if (status === 429) {
    return retryAfter
      ? `Rate limit reached (HTTP 429). Retry after ${retryAfter}s.`
      : 'Rate limit reached (HTTP 429). Please slow down before re-running.';
  }
  if (status === 503) {
    return 'Evaluation service is temporarily unavailable (HTTP 503).';
  }
  return `Evaluation request failed (HTTP ${status}).`;
}

const DEFAULT_CORPUS = `# Pricing
Starter websites start at INR 15,000. Autonomous AI agents connected to CRM start at INR 75,000.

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
  const { profile } = useAuth();
  const [corpus, setCorpus] = useState(DEFAULT_CORPUS);
  const [casesJson, setCasesJson] = useState(DEFAULT_CASES);
  const [report, setReport] = useState<EvalSuiteReport | null>(null);
  const [runMeta, setRunMeta] = useState('');
  const [running, setRunning] = useState(false);
  const [error, setError] = useState('');

  async function handleRun() {
    setError('');
    setRunMeta('');
    let parsed: Array<{
      id: string;
      question: string;
      expectedTerms: string[];
    }>;
    try {
      const raw: unknown = JSON.parse(casesJson);
      if (!Array.isArray(raw)) {
        setError('Golden cases must be a JSON array.');
        return;
      }
      parsed = raw as Array<{
        id: string;
        question: string;
        expectedTerms: string[];
      }>;
    } catch {
      setError('Invalid JSON in Golden Dataset.');
      return;
    }

    if (!profile) {
      const chunks = chunkKnowledgeText(corpus);
      setReport(runGoldenEvaluation(chunks, parsed, 5));
      setRunMeta('Local deterministic preview (sign in to execute via POST /api/evals/run).');
      return;
    }

    setRunning(true);
    try {
      const res = await fetch('/api/evals/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'rag',
          documentText: corpus,
          cases: parsed,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as EvalApiResponse;
      if (!res.ok) {
        setError(formatEvalHttpError(res.status, data.error, res.headers.get('Retry-After')));
        return;
      }
      if (!data.ragReport) {
        setError('Server response did not include a RAG evaluation report.');
        return;
      }
      setReport(data.ragReport);
      setRunMeta(
        `Server-verified via /api/evals/run${data.evaluatedAt ? ` at ${new Date(data.evaluatedAt).toLocaleTimeString()}` : ''} · ${data.tokensUsed ?? 0} LLM tokens`
      );
    } catch {
      setError('Unable to reach /api/evals/run.');
    } finally {
      setRunning(false);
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
        {runMeta && <p className="text-xs text-[#0C7C92]">{runMeta}</p>}
        <div className="flex justify-end">
          <button
            type="button"
            disabled={running}
            onClick={() => void handleRun()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0C7C92] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0A677A] disabled:opacity-50"
          >
            <Play className="h-4 w-4" />
            {running ? 'Running...' : 'Run Evaluation Suite'}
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
