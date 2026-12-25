'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  FileSearch,
  FileText,
  Gauge,
  Globe,
  Loader2,
  Mic,
  Receipt,
  Send,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { AGENT_SKILLS } from '@/lib/agent/registry';
import type { AgentRunResponse } from '@/lib/agent/types';

const QUICK_ACTIONS = [
  { label: 'SEO Audit', command: '/seo https://astrasai.in', icon: Gauge },
  { label: 'Page Snapshot', command: '/fetch https://astrasai.in', icon: Globe },
  { label: 'Claim Evidence', command: '/verify India exports grew 12% in 2026 according to a report.', icon: FileSearch },
  { label: 'Format CSV', command: '/doc Name,Role\nAsha,Founder', icon: FileText },
  { label: 'Invoice Audit', command: '/audit', icon: Receipt },
  { label: 'Voice Studio', command: '/voice', icon: Mic },
  { label: 'Website Builder', command: '/build', icon: Sparkles },
];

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
      const data = (await res.json().catch(() => null)) as
        | (AgentRunResponse & { error?: string })
        | null;
      if (!res.ok || !data?.cardType) {
        setError(data?.error || 'Could not process that request right now.');
        return;
      }
      setRuns((prev) => [data, ...prev].slice(0, 12));
      if (!overrideMessage) setInput('');
    } catch {
      setError('Connection error while reaching Astras Agent.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Studio Sidebar */}
      <aside className="lg:col-span-4 rounded-[26px] border border-white/[0.1] bg-[#0B101C] p-5 space-y-4 shadow-[0_24px_80px_rgba(0,0,0,0.35)]">
        <div>
          <h2 className="text-sm font-bold text-[#F5F7FB] flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-cyan-300" />
            Studios
          </h2>
          <p className="text-[11px] text-[#94A3B8] mt-0.5">
            Purpose-built workspaces powered by one intelligent core.
          </p>
        </div>

        <div className="space-y-2">
          {AGENT_SKILLS.filter((s) => s.studioHref !== '/agent').map((skill) => (
            <Link
              key={skill.id}
              href={skill.studioHref}
              className="group block p-3.5 rounded-xl border border-white/[0.08] bg-[#05070E] hover:border-cyan-400/40 hover:bg-[#080D19] transition-all"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#F5F7FB] group-hover:text-white">
                  {skill.name}
                </span>
                <span className="text-[10px] font-mono text-cyan-300/90 px-1.5 py-0.5 rounded bg-cyan-500/10">
                  {skill.slashCommand}
                </span>
              </div>
              <p className="text-[11px] text-[#94A3B8] mt-1.5 leading-snug">{skill.shortDesc}</p>
            </Link>
          ))}
        </div>

        <div className="p-3 rounded-xl border border-emerald-500/25 bg-emerald-500/10 text-[11px] text-emerald-200 flex items-start gap-2 leading-relaxed">
          <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
          <span>Every run includes input validation and a transparent step-by-step execution trace.</span>
        </div>
      </aside>

      {/* Command Launcher & Activity Stream */}
      <div className="lg:col-span-8 space-y-5">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleRun();
          }}
          className="rounded-[26px] border border-white/[0.1] bg-[#0B101C] p-5 sm:p-6 space-y-4 shadow-[0_24px_80px_rgba(0,0,0,0.4)]"
        >
          <div className="flex flex-wrap gap-2">
            {QUICK_ACTIONS.map((action) => {
              const Icon = action.icon;
              return (
                <button
                  key={action.label}
                  type="button"
                  onClick={() => setInput(action.command)}
                  className="px-3 py-1.5 rounded-full border border-white/[0.1] bg-[#05070E] text-xs font-medium text-[#CBD5E1] hover:border-cyan-400/45 hover:text-white inline-flex items-center gap-1.5 transition-colors"
                >
                  <Icon className="w-3.5 h-3.5 text-cyan-300" />
                  {action.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              placeholder="Ask Astras or type a command (e.g. /seo https://your-site.com)"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              className="flex-1 px-4 py-3.5 rounded-xl bg-[#05070E] border border-white/[0.12] text-sm text-[#F5F7FB] placeholder-[#94A3B8]/60 focus:outline-none focus:border-[#3B82F6]"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="aurora-btn px-6 py-3.5 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50 shrink-0"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              Run
            </button>
          </div>

          {error && (
            <div
              role="alert"
              className="p-3 rounded-xl border border-amber-500/35 bg-amber-500/10 text-amber-200 text-xs flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
        </form>

        {/* Activity Stream Cards */}
        <div className="space-y-4">
          {runs.length === 0 ? (
            <div className="rounded-[26px] border border-dashed border-white/[0.12] bg-[#0B101C]/60 p-12 text-center space-y-2.5">
              <div className="w-12 h-12 rounded-2xl border border-indigo-400/30 bg-indigo-500/10 flex items-center justify-center mx-auto">
                <Sparkles className="w-6 h-6 text-indigo-300" />
              </div>
              <h3 className="text-lg font-bold text-[#F5F7FB]">Ready when you are</h3>
              <p className="text-xs text-[#94A3B8] max-w-md mx-auto leading-relaxed">
                Select a quick action above or open any Studio on the left. Results appear here as
                structured cards with full execution transparency.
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
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] ${
                        run.meta.policyStatus === 'passed'
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : 'bg-amber-500/15 text-amber-300'
                      }`}
                    >
                      {run.meta.policyStatus}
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

                {run.cardType === 'seo_scorecard' && (
                  <div className="space-y-2 text-xs text-[#CBD5E1]">
                    <p className="text-base font-bold text-[#F5F7FB]">
                      SEO Score:{' '}
                      <span className="text-cyan-300">{String(run.data.totalScore)}/100</span>{' '}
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
                    <p className="text-sm font-bold text-[#F5F7FB]">
                      {String(run.data.title || run.data.url)}
                    </p>
                    <p>{String(run.data.metaDescription || 'No meta description found.')}</p>
                    <p className="text-[#94A3B8]">
                      Headings: {(run.data.headings as string[]).slice(0, 4).join(' · ') || 'None'}
                    </p>
                  </div>
                )}

                {run.cardType === 'missing_fields' && (
                  <p className="text-xs text-[#CBD5E1]">{String(run.data.message)}</p>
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
                      Structured into {(run.data.sections as unknown[]).length} section(s). Open
                      Document Studio to export PDF, Excel, Word, PowerPoint, CSV, or Markdown.
                    </p>
                  </div>
                )}

                {run.cardType === 'markdown' && (
                  <p className="text-xs text-[#CBD5E1] whitespace-pre-wrap leading-relaxed">
                    {String(run.data.content)}
                  </p>
                )}

                <details className="text-[11px] text-[#94A3B8] pt-1">
                  <summary className="cursor-pointer hover:text-[#CBD5E1]">
                    Execution trace ({run.trace.length} steps)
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
