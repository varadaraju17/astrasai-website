'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  CornerDownLeft,
  ExternalLink,
  Loader2,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { AGENT_SKILLS } from '@/lib/agent/registry';
import { StudioMark, WindowChrome } from '@/components/ui/EnterpriseUI';
import type { AgentRunResponse, ClaimEvidenceItem, DocSection } from '@/lib/agent/types';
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
  rag_sandbox: 'rag',
};

const QUICK_ACTIONS: Array<{
  label: string;
  command: string;
  kind: 'seo' | 'brand' | 'evidence' | 'docs' | 'invoice' | 'voice' | 'rag' | 'builder';
}> = [
  { label: 'SEO Audit', command: '/seo https://astrasai.in', kind: 'seo' },
  { label: 'Page Snapshot', command: '/fetch https://astrasai.in', kind: 'brand' },
  { label: 'Claim Evidence', command: '/verify India exports grew 12% in 2026 according to a report.', kind: 'evidence' },
  { label: 'Format CSV', command: '/doc Name,Role\nAsha,Founder', kind: 'docs' },
  { label: 'Invoice Audit', command: '/audit', kind: 'invoice' },
  { label: 'Voice Studio', command: '/voice', kind: 'voice' },
  { label: 'RAG Sandbox', command: '/rag', kind: 'rag' },
  { label: 'Website Builder', command: '/build', kind: 'builder' },
];

/** Safe inline bold & code formatter (no dangerouslySetInnerHTML). */
function renderInline(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((p, i) => {
    if (p.startsWith('**') && p.endsWith('**') && p.length > 4) {
      return (
        <strong key={i} className="text-[#F8FAFC] font-semibold">
          {p.slice(2, -2)}
        </strong>
      );
    }
    if (p.startsWith('`') && p.endsWith('`') && p.length > 2) {
      return (
        <code key={i} className="px-1.5 py-0.5 rounded bg-white/[0.08] font-mono text-[11px] text-cyan-200">
          {p.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={i}>{p}</React.Fragment>;
  });
}

function FormattedMarkdown({ text }: { text: string }) {
  const lines = text.split(/\r?\n/);
  return (
    <div className="space-y-2 text-xs sm:text-sm text-[#CBD5E1] leading-relaxed">
      {lines.map((raw, i) => {
        const line = raw.trim();
        if (!line) return null;
        const h = line.match(/^#{1,3}\s+(.*)$/);
        if (h) {
          return (
            <h4 key={i} className="text-sm font-bold text-[#F8FAFC] pt-1">
              {renderInline(h[1])}
            </h4>
          );
        }
        const b = line.match(/^(?:[-*•]|\d+\.)\s+(.*)$/);
        if (b) {
          return (
            <div key={i} className="flex items-start gap-2 pl-1">
              <span className="mt-2 w-1.5 h-1.5 rounded-full bg-cyan-400 shrink-0" />
              <p>{renderInline(b[1])}</p>
            </div>
          );
        }
        return <p key={i}>{renderInline(line)}</p>;
      })}
    </div>
  );
}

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
        <WindowChrome title="Command Console" subtitle="agent.astrasai.in" badge="Ready">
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
                  placeholder="Ask anything or run a command (e.g. /seo https://your-site.com)"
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
                  Ask a direct question for an instant AI answer, or pick a quick action above to
                  generate rich, structured cards.
                </p>
              </div>
            </div>
          ) : (
            runs.map((run) => (
              <article key={run.requestId} className="ent-panel rounded-[22px] p-5 sm:p-6 space-y-4">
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
                  <div className="space-y-4">
                    <div className="flex items-center gap-4 p-4 rounded-xl ent-well">
                      <div className="w-14 h-14 rounded-2xl border border-emerald-400/35 bg-emerald-500/10 flex flex-col items-center justify-center shrink-0">
                        <span className="text-xl font-bold font-mono text-emerald-300 tabular-nums-strict">
                          {String(run.data.totalScore)}
                        </span>
                        <span className="text-[9px] font-mono text-[#94A3B8]">/ 100</span>
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#F8FAFC]">
                          Grade {String(run.data.grade)} · {String(run.data.wordCount)} words
                        </p>
                        <p className="text-xs text-[#94A3B8] truncate">{String(run.data.url)}</p>
                      </div>
                    </div>
                    {(run.data.topFixes as string[]).length > 0 && (
                      <div className="space-y-1.5 text-xs text-[#CBD5E1]">
                        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-amber-300">
                          Priority Improvements
                        </p>
                        {(run.data.topFixes as string[]).map((fix, i) => (
                          <div key={i} className="flex items-start gap-2">
                            <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" />
                            <p>{fix}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {run.cardType === 'url_summary' && (
                  <div className="space-y-3 text-xs text-[#CBD5E1]">
                    <div className="p-4 rounded-xl ent-well space-y-1.5">
                      <p className="text-[11px] font-mono text-emerald-300 truncate">
                        {String(run.data.url)}
                      </p>
                      <p className="text-sm font-bold text-[#F8FAFC]">
                        {String(run.data.title || run.data.url)}
                      </p>
                      <p className="leading-relaxed">
                        {String(run.data.metaDescription || 'No meta description detected.')}
                      </p>
                    </div>
                    {Array.isArray(run.data.colorHints) && run.data.colorHints.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2">
                        {(run.data.colorHints as string[]).map((hex) => (
                          <span
                            key={hex}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-white/[0.08] bg-[#050812] font-mono text-[10px]"
                          >
                            <span className="w-3 h-3 rounded border border-white/20" style={{ backgroundColor: hex }} />
                            {hex}
                          </span>
                        ))}
                      </div>
                    )}
                    {Array.isArray(run.data.headings) && run.data.headings.length > 0 && (
                      <p className="text-[#94A3B8]">
                        <strong className="text-[#E2E8F0]">Headings:</strong>{' '}
                        {(run.data.headings as string[]).slice(0, 6).join(' · ')}
                      </p>
                    )}
                  </div>
                )}

                {run.cardType === 'missing_fields' && (
                  <div className="space-y-3">
                    <p className="text-xs sm:text-sm text-[#CBD5E1] leading-relaxed">
                      {String(run.data.message)}
                    </p>
                    {run.meta.studioHref && (
                      <Link
                        href={run.meta.studioHref}
                        className="aurora-btn inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold"
                      >
                        Launch Workspace <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    )}
                  </div>
                )}

                {run.cardType === 'claim_evidence' && (
                  <div className="space-y-3">
                    {(run.data.claims as ClaimEvidenceItem[]).map((claim, idx) => (
                      <div key={idx} className="p-4 rounded-xl ent-well space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-[0.06em] border border-cyan-400/30 bg-cyan-500/10 text-cyan-200">
                            {claim.category.replace('_', ' ')}
                          </span>
                          <span className="text-[10px] font-mono text-[#94A3B8]">Claim #{idx + 1}</span>
                        </div>
                        <blockquote className="border-l-2 border-cyan-400/50 pl-3 text-xs sm:text-sm text-[#F8FAFC]">
                          &ldquo;{claim.quote}&rdquo;
                        </blockquote>
                        <div className="flex flex-wrap gap-1.5">
                          {claim.verificationLinks.map((lnk) => (
                            <a
                              key={lnk.label}
                              href={lnk.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-2.5 py-1 rounded-lg border border-white/[0.1] bg-[#0B101C] text-[11px] font-medium text-cyan-200 hover:border-cyan-400/45 inline-flex items-center gap-1"
                            >
                              {lnk.label}
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          ))}
                        </div>
                      </div>
                    ))}
                    <p className="text-[11px] text-amber-200/90">{String(run.data.disclaimer)}</p>
                  </div>
                )}

                {run.cardType === 'doc_preview' && (
                  <div className="space-y-3">
                    <p className="text-sm font-bold text-[#F8FAFC]">{String(run.data.title)}</p>
                    {(run.data.sections as DocSection[]).slice(0, 4).map((sec, i) => (
                      <div key={i} className="p-3.5 rounded-xl ent-well space-y-2">
                        <p className="text-xs font-semibold text-cyan-300">{sec.heading}</p>
                        {sec.paragraphs.map((p, pi) => (
                          <p key={pi} className="text-xs text-[#CBD5E1]">{p}</p>
                        ))}
                        {sec.table && (
                          <div className="overflow-x-auto">
                            <table className="w-full text-left text-[11px]">
                              <thead>
                                <tr className="border-b border-white/[0.1] text-[#94A3B8]">
                                  {sec.table.headers.map((h, hi) => (
                                    <th key={hi} className="py-1.5 pr-3 font-semibold">{h}</th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-white/[0.06] text-[#E2E8F0]">
                                {sec.table.rows.slice(0, 8).map((r, ri) => (
                                  <tr key={ri}>
                                    {r.map((c, ci) => (
                                      <td key={ci} className="py-1.5 pr-3">{c}</td>
                                    ))}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {run.cardType === 'markdown' && (
                  <FormattedMarkdown text={String(run.data.content)} />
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
