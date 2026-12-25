'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  CornerDownLeft,
  Loader2,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { AGENT_SKILLS } from '@/lib/agent/registry';
import { StudioMark, WindowChrome } from '@/components/ui/EnterpriseUI';
import type { AgentRunResponse } from '@/lib/agent/types';
import type { AgentSkillId } from '@/types';

const SKILL_MARK: Record<
  AgentSkillId,
  'agent' | 'builder' | 'seo' | 'invoice' | 'docs' | 'voice' | 'evidence' | 'brand' | 'rag'
> = {
  chat: 'agent',
  fetch_url: 'brand',
  website_builder: 'builder',
  seo_snapshot: 'seo',
  invoice_auditor: 'invoice',
  doc_studio: 'docs',
  brand_snapshot: 'brand',
  claim_evidence: 'evidence',
  voice_studio: 'voice',
};

const QUICK_ACTIONS: Array<{
  label: string;
  command: string;
  kind: 'seo' | 'brand' | 'evidence' | 'docs' | 'invoice' | 'voice' | 'builder';
}> = [
  { label: 'SEO Audit', command: '/seo https://astrasai.in', kind: 'seo' },
  { label: 'Page Snapshot', command: '/fetch https://astrasai.in', kind: 'brand' },
  { label: 'Claim Evidence', command: '/verify India exports grew 12% in 2026 according to a report.', kind: 'evidence' },
  { label: 'Format CSV', command: '/doc Name,Role\nAsha,Founder', kind: 'docs' },
  { label: 'Invoice Audit', command: '/audit', kind: 'invoice' },
  { label: 'Voice Studio', command: '/voice', kind: 'voice' },
  { label: 'Website Builder', command: '/build', kind: 'builder' },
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
      <aside className="lg:col-span-4 ent-panel rounded-[24px] p-5 space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-white/[0.07]">
          <div>
            <h2 className="text-sm font-bold text-[#F8FAFC] flex items-center gap-2">
              <StudioMark kind="agent" className="w-5 h-5" />
              Studios
            </h2>
            <p className="text-[11px] text-[#94A3B8] mt-0.5">
              Purpose-built workspaces on one core.
            </p>
          </div>
          <span className="text-[10px] font-mono px-2 py-0.5 rounded-full border border-white/[0.1] bg-white/[0.04] text-[#CBD5E1]">
            {AGENT_SKILLS.filter((s) => s.studioHref !== '/agent').length}
          </span>
        </div>

        <div className="space-y-2">
          {AGENT_SKILLS.filter((s) => s.studioHref !== '/agent').map((skill) => (
            <Link
              key={skill.id}
              href={skill.studioHref}
              className="group flex items-start gap-3 p-3 rounded-xl border border-white/[0.07] bg-[#050812]/80 hover:border-cyan-400/40 hover:bg-[#0D1426] transition-all"
            >
              <div className="w-9 h-9 rounded-xl border border-white/[0.09] bg-[#090E1C] flex items-center justify-center shrink-0 mt-0.5 group-hover:scale-105 transition-transform">
                <StudioMark kind={SKILL_MARK[skill.id]} className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#F8FAFC] group-hover:text-cyan-200 transition-colors truncate">
                    {skill.name}
                  </span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-[#94A3B8] opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                </div>
                <p className="text-[11px] text-[#94A3B8] mt-0.5 leading-snug line-clamp-2">
                  {skill.shortDesc}
                </p>
              </div>
            </Link>
          ))}
        </div>

        <div className="p-3 rounded-xl border border-emerald-400/20 bg-emerald-500/[0.08] text-[11px] text-emerald-200 flex items-start gap-2 leading-relaxed">
          <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
          <span>Every execution is validated and logged with a transparent trace.</span>
        </div>
      </aside>

      {/* Command Console & Output Stream */}
      <div className="lg:col-span-8 space-y-5">
        <WindowChrome
          title="Command Console"
          subtitle="agent.astrasai.in"
          badge="Ready"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleRun();
            }}
            className="p-5 sm:p-6 space-y-4 bg-[#070B15]/80"
          >
            <div className="flex flex-wrap gap-2">
              {QUICK_ACTIONS.map((action) => (
                <button
                  key={action.label}
                  type="button"
                  onClick={() => setInput(action.command)}
                  className="px-3 py-1.5 rounded-full border border-white/[0.1] bg-[#0B101C] text-xs font-medium text-[#CBD5E1] hover:border-cyan-400/45 hover:text-white inline-flex items-center gap-1.5 transition-all"
                >
                  <StudioMark kind={action.kind} className="w-3.5 h-3.5" />
                  {action.label}
                </button>
              ))}
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <input
                  type="text"
                  placeholder="Ask Astras or enter a command (e.g. /seo https://your-site.com)"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  className="ent-input w-full pl-4 pr-14 py-3.5 rounded-xl text-sm text-[#F8FAFC] placeholder-[#94A3B8]/60"
                />
                <span
                  aria-hidden="true"
                  className="hidden sm:inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-white/[0.1] bg-white/[0.04] text-[10px] font-mono text-[#94A3B8] absolute right-3 top-1/2 -translate-y-1/2"
                >
                  <CornerDownLeft className="w-2.5 h-2.5" />
                </span>
              </div>
              <button
                type="submit"
                disabled={loading || !input.trim()}
                className="aurora-btn px-6 py-3.5 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-45 shrink-0"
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
        </WindowChrome>

        {/* Activity Stream Cards */}
        <div className="space-y-4">
          {runs.length === 0 ? (
            <div className="ent-panel rounded-[24px] p-10 sm:p-12 text-center space-y-4 relative overflow-hidden">
              <div aria-hidden="true" className="pointer-events-none absolute inset-0 ent-grid-subtle opacity-45" />
              <div className="relative z-10 flex flex-col items-center space-y-3">
                <div className="w-16 h-16 rounded-2xl border border-white/[0.1] bg-[#050812] shadow-[inset_0_1px_0_rgba(255,255,255,0.1),0_12px_40px_rgba(99,102,241,0.2)] flex items-center justify-center">
                  <StudioMark kind="agent" className="w-9 h-9" />
                </div>
                <h3 className="text-lg font-bold text-[#F8FAFC] tracking-tight">
                  Ready for your first command
                </h3>
                <p className="text-xs sm:text-sm text-[#94A3B8] max-w-md mx-auto leading-relaxed">
                  Select a quick action above or open any studio on the left. Results appear here as
                  structured, auditable cards.
                </p>
              </div>
            </div>
          ) : (
            runs.map((run) => (
              <article
                key={run.requestId}
                className="ent-panel rounded-[22px] p-5 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/[0.08]">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                    <span className="text-[#F8FAFC] font-semibold">{run.skillId}</span>
                    <span className="text-[#94A3B8]">· {run.meta.provider}</span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] ${
                        run.meta.policyStatus === 'passed'
                          ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-400/25'
                          : 'bg-amber-500/15 text-amber-300 border border-amber-400/25'
                      }`}
                    >
                      {run.meta.policyStatus}
                    </span>
                  </div>
                  {run.meta.studioHref && run.meta.studioHref !== '/agent' && (
                    <Link
                      href={run.meta.studioHref}
                      className="text-xs font-semibold text-cyan-300 hover:text-white inline-flex items-center gap-1 transition-colors"
                    >
                      Open Studio <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  )}
                </div>

                {run.cardType === 'seo_scorecard' && (
                  <div className="space-y-2 text-xs text-[#CBD5E1]">
                    <p className="text-base font-bold text-[#F8FAFC]">
                      SEO Score:{' '}
                      <span className="text-cyan-300 tabular-nums-strict">
                        {String(run.data.totalScore)}/100
                      </span>{' '}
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
                    <p className="text-sm font-bold text-[#F8FAFC]">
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
                    <p className="font-semibold text-[#F8FAFC]">
                      Extracted {(run.data.claims as unknown[]).length} verifiable claim(s)
                    </p>
                    <p className="text-amber-200">{String(run.data.disclaimer)}</p>
                  </div>
                )}

                {run.cardType === 'doc_preview' && (
                  <div className="space-y-1 text-xs text-[#CBD5E1]">
                    <p className="font-semibold text-[#F8FAFC]">{String(run.data.title)}</p>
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
