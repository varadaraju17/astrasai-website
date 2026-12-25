'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Loader2,
  Send,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { AGENT_SKILLS } from '@/lib/agent/registry';
import type { AgentRunResponse } from '@/lib/agent/types';

export default function AgentWorkspace() {
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [runs, setRuns] = useState<AgentRunResponse[]>([]);

  const handleRun = async (overrideMessage?: string) => {
    const message = (overrideMessage ?? input).trim();
    if (!message || loading) return;
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/agent/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message }),
      });
      const data = (await res.json().catch(() => null)) as AgentRunResponse & { error?: string } | null;
      if (!res.ok || !data?.cardType) {
        setError(data?.error || 'Could not run agent command right now.');
        return;
      }
      setRuns((prev) => [data, ...prev].slice(0, 12));
      if (!overrideMessage) setInput('');
    } catch {
      setError('Network error while contacting the Agent Hub.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Studio Sidebar */}
      <aside className="lg:col-span-4 rounded-[26px] border border-white/[0.1] bg-[#0B101C] p-5 space-y-4">
        <div>
          <h2 className="text-sm font-bold text-[#F5F7FB] flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-cyan-300" />
            Guided Studios
          </h2>
          <p className="text-[11px] text-[#94A3B8] mt-0.5">
            Dedicated SEO-friendly workspaces sharing one brain.
          </p>
        </div>

        <div className="space-y-2">
          {AGENT_SKILLS.filter((s) => s.studioHref !== '/agent').map((skill) => (
            <Link
              key={skill.id}
              href={skill.studioHref}
              className="block p-3 rounded-xl border border-white/[0.08] bg-[#05070E] hover:border-cyan-400/40 transition-colors"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#F5F7FB]">{skill.name}</span>
                <span className="text-[10px] font-mono text-cyan-300">{skill.slashCommand}</span>
              </div>
              <p className="text-[11px] text-[#94A3B8] mt-1 leading-snug">{skill.shortDesc}</p>
            </Link>
          ))}
        </div>

        <div className="p-3 rounded-xl border border-emerald-500/25 bg-emerald-500/10 text-[11px] text-emerald-200 flex items-start gap-2">
          <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            Deterministic 0-token routing runs before any AI model call. New skills default OFF in
            /admin until enabled.
          </span>
        </div>
      </aside>

      {/* Command Launcher & Activity Stream */}
      <div className="lg:col-span-8 space-y-5">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleRun();
          }}
          className="rounded-[26px] border border-white/[0.1] bg-[#0B101C] p-5 space-y-4"
        >
          <div className="flex flex-wrap gap-1.5">
            {[
              '/seo https://astrasai.in',
              '/fetch https://astrasai.in',
              '/verify India exports grew 12% in 2026 according to a report.',
              '/doc Name,Role\nAsha,Founder',
              '/audit',
              '/build',
            ].map((sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => setInput(sample)}
                className="px-2.5 py-1 rounded-lg border border-white/[0.08] bg-[#05070E] text-[11px] font-mono text-[#93C5FD] hover:border-cyan-400/40 hover:text-white truncate max-w-[240px]"
              >
                {sample}
              </button>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              placeholder="Try /seo https://..., /fetch https://..., /verify <claim>, /doc <CSV>, or /build"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              className="flex-1 px-4 py-3 rounded-xl bg-[#05070E] border border-white/[0.12] text-sm text-[#F5F7FB] placeholder-[#94A3B8]/60 focus:outline-none focus:border-[#3B82F6]"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="aurora-btn px-5 py-3 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50 shrink-0"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              Run
            </button>
          </div>

          {error && (
            <div role="alert" className="p-3 rounded-xl border border-amber-500/35 bg-amber-500/10 text-amber-200 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
        </form>

        {/* Activity Stream Cards */}
        <div className="space-y-4">
          {runs.length === 0 ? (
            <div className="rounded-[26px] border border-dashed border-white/[0.12] bg-[#0B101C]/60 p-10 text-center space-y-2">
              <h3 className="text-lg font-bold text-[#F5F7FB]">Ready for your command</h3>
              <p className="text-xs text-[#94A3B8] max-w-md mx-auto leading-relaxed">
                Pick a slash command chip above or choose a Guided Studio on the left. Every output
                renders as a validated structured card with a visible tool trace.
              </p>
            </div>
          ) : (
            runs.map((run) => (
              <article
                key={run.requestId}
                className="rounded-[24px] border border-white/[0.1] bg-[#0B101C] p-5 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/[0.08]">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                    <span className="text-[#F5F7FB] font-semibold">{run.skillId}</span>
                    <span className="text-[#94A3B8]">· {run.meta.provider}</span>
                    <span className="text-cyan-300">· {run.meta.totalTokens} tok</span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] ${
                        run.meta.policyStatus === 'passed'
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : 'bg-amber-500/15 text-amber-300'
                      }`}
                    >
                      policy: {run.meta.policyStatus}
                    </span>
                  </div>
                  {run.meta.studioHref && run.meta.studioHref !== '/agent' && (
                    <Link
                      href={run.meta.studioHref}
                      className="text-xs font-semibold text-cyan-300 hover:text-cyan-200 inline-flex items-center gap-1"
                    >
                      Open Studio <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  )}
                </div>

                {/* Typed Card Body */}
                {run.cardType === 'seo_scorecard' && (
                  <div className="space-y-2 text-xs text-[#CBD5E1]">
                    <p className="text-base font-bold text-[#F5F7FB]">
                      SEO Score: <span className="text-cyan-300">{String(run.data.totalScore)}/100</span>{' '}
                      (Grade {String(run.data.grade)})
                    </p>
                    <p className="text-[#94A3B8]">{String(run.data.url)}</p>
                    <ul className="space-y-1 pt-1">
                      {(run.data.topFixes as string[]).map((fix, i) => (
                        <li key={i}>• {fix}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {run.cardType === 'url_summary' && (
                  <div className="space-y-2 text-xs text-[#CBD5E1]">
                    <p className="text-sm font-bold text-[#F5F7FB]">{String(run.data.title || run.data.url)}</p>
                    <p>{String(run.data.metaDescription || 'No meta description found.')}</p>
                    <p className="text-[#94A3B8]">
                      Headings: {(run.data.headings as string[]).slice(0, 4).join(' · ') || 'None'}
                    </p>
                  </div>
                )}

                {run.cardType === 'missing_fields' && (
                  <div className="space-y-2 text-xs text-[#CBD5E1]">
                    <p>{String(run.data.message)}</p>
                  </div>
                )}

                {run.cardType === 'claim_evidence' && (
                  <div className="space-y-2 text-xs text-[#CBD5E1]">
                    <p className="font-semibold text-[#F5F7FB]">
                      Extracted {(run.data.claims as unknown[]).length} verifiable claim(s)
                    </p>
                    <p className="text-amber-200">{String(run.data.disclaimer)}</p>
                  </div>
                )}

                {run.cardType === 'doc_preview' && (
                  <div className="space-y-1 text-xs text-[#CBD5E1]">
                    <p className="font-semibold text-[#F5F7FB]">{String(run.data.title)}</p>
                    <p className="text-[#94A3B8]">
                      Parsed locally into {(run.data.sections as unknown[]).length} section(s). Open
                      Document Studio to export PDF, Excel, Word, PowerPoint, CSV, or Markdown.
                    </p>
                  </div>
                )}

                {run.cardType === 'markdown' && (
                  <p className="text-xs text-[#CBD5E1] whitespace-pre-wrap leading-relaxed">
                    {String(run.data.content)}
                  </p>
                )}

                {/* Collapsible Tool Trace */}
                <details className="text-[11px] text-[#94A3B8] pt-1">
                  <summary className="cursor-pointer hover:text-[#CBD5E1]">
                    View execution trace ({run.trace.length} steps)
                  </summary>
                  <ul className="mt-2 space-y-1 pl-3 border-l border-white/[0.1]">
                    {run.trace.map((t, i) => (
                      <li key={i} className="font-mono">
                        [{t.status}] {t.step} {t.detail ? `— ${t.detail}` : ''}
                      </li>
                    ))}
                  </ul>
                </details>
              </article>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
