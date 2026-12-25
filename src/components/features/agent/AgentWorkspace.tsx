'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  Check,
  Copy,
  ExternalLink,
  Loader2,
  Plus,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { AGENT_SKILLS } from '@/lib/agent/registry';
import { StudioMark } from '@/components/ui/EnterpriseUI';
import { PENDING_POSTER_BG_KEY } from '@/lib/marketing/imagePresets';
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

const SUGGESTIONS: Array<{
  title: string;
  desc: string;
  command: string;
  kind: 'seo' | 'brand' | 'evidence' | 'docs' | 'invoice' | 'rag';
}> = [
  {
    title: 'Generate an HD image',
    desc: 'Studio visuals right in chat',
    command: 'generate an image of a modern luxury dental clinic interior with warm natural light',
    kind: 'brand',
  },
  {
    title: 'Audit a website SEO',
    desc: '10 technical checks & score',
    command: '/seo https://astrasai.in',
    kind: 'seo',
  },
  {
    title: 'Inspect any webpage',
    desc: 'Title, nav, headings & colors',
    command: '/fetch https://astrasai.in',
    kind: 'brand',
  },
  {
    title: 'Verify a claim',
    desc: 'Quotes & primary-source links',
    command: '/verify India exports grew 12% in 2026 according to a report.',
    kind: 'evidence',
  },
  {
    title: 'Format CSV into table',
    desc: 'Clean structured preview',
    command: '/doc Name,Role,Location\nAsha,Founder,Bangalore\nRohan,Lead,Mumbai',
    kind: 'docs',
  },
  {
    title: 'Plan a marketing campaign',
    desc: 'Strategy, hooks & content ideas',
    command: 'Create a 7-day Instagram content plan to get leads for an AI agency in Bangalore.',
    kind: 'rag',
  },
];

interface ChatEntry {
  id: string;
  userMessage: string;
  response?: AgentRunResponse;
  error?: string;
}

/** Safe inline bold & code formatter (no dangerouslySetInnerHTML). */
function renderInline(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((p, i) => {
    if (p.startsWith('**') && p.endsWith('**') && p.length > 4) {
      return (
        <strong key={i} className="text-[#0F172A] font-semibold">
          {p.slice(2, -2)}
        </strong>
      );
    }
    if (p.startsWith('`') && p.endsWith('`') && p.length > 2) {
      return (
        <code
          key={i}
          className="px-1.5 py-0.5 rounded bg-slate-900/[0.05] font-mono text-[11px] text-cyan-700"
        >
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
    <div className="space-y-2.5 text-sm text-[#334155] leading-relaxed">
      {lines.map((raw, i) => {
        const line = raw.trim();
        if (!line) return null;
        const h = line.match(/^#{1,3}\s+(.*)$/);
        if (h) {
          return (
            <h4 key={i} className="text-[15px] font-bold text-[#0F172A] pt-1">
              {renderInline(h[1])}
            </h4>
          );
        }
        const b = line.match(/^(?:[-*•]|\d+\.)\s+(.*)$/);
        if (b) {
          return (
            <div key={i} className="flex items-start gap-2.5 pl-1">
              <span className="mt-2.5 w-1.5 h-1.5 rounded-full bg-cyan-400 shrink-0" />
              <p>{renderInline(b[1])}</p>
            </div>
          );
        }
        return <p key={i}>{renderInline(line)}</p>;
      })}
    </div>
  );
}

function AssistantPayload({ run }: { run: AgentRunResponse }) {
  if (run.cardType === 'seo_scorecard') {
    return (
      <div className="space-y-3">
        <div className="flex items-center gap-4 p-4 rounded-2xl ent-well">
          <div className="w-14 h-14 rounded-2xl border border-emerald-400/35 bg-emerald-500/10 flex flex-col items-center justify-center shrink-0">
            <span className="text-xl font-bold font-mono text-emerald-700 tabular-nums-strict">
              {String(run.data.totalScore)}
            </span>
            <span className="text-[9px] font-mono text-[#475569]">/ 100</span>
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-[#0F172A]">
              Grade {String(run.data.grade)} · {String(run.data.wordCount)} words
            </p>
            <p className="text-xs text-[#475569] truncate">{String(run.data.url)}</p>
          </div>
        </div>
        {(run.data.topFixes as string[]).length > 0 && (
          <div className="space-y-1.5 text-sm text-[#334155]">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-amber-700">
              Priority Improvements
            </p>
            {(run.data.topFixes as string[]).map((fix, i) => (
              <div key={i} className="flex items-start gap-2">
                <span className="mt-2 w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" />
                <p>{fix}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (run.cardType === 'image_card') {
    const dataUrl = String(run.data.dataUrl || '');
    const usedPrompt = String(run.data.usedPrompt || run.data.prompt || '');
    return (
      <div className="space-y-3">
        <div className="overflow-hidden rounded-2xl border border-slate-900/[0.1] bg-[#F8FAFC]">
          <img
            src={dataUrl}
            alt={String(run.data.prompt || 'Generated visual')}
            className="w-full max-h-[420px] object-contain"
          />
        </div>
        {usedPrompt && (
          <p className="text-xs text-[#475569] leading-relaxed">
            <strong className="text-[#334155]">Art direction:</strong> {usedPrompt}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <a
            href={dataUrl}
            download="astras-ai-image.jpg"
            className="px-3.5 py-2 rounded-xl border border-slate-900/[0.1] bg-[#F8FAFC] text-xs font-semibold text-[#334155] hover:border-cyan-400/40 inline-flex items-center gap-1.5"
          >
            Download Image
          </a>
          <Link
            href="/tools/marketing-studio"
            onClick={() => {
              try {
                window.sessionStorage.setItem(PENDING_POSTER_BG_KEY, dataUrl);
              } catch {
                // Ignore storage quota errors
              }
            }}
            className="aurora-btn px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
          >
            Open in Poster Designer
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>
    );
  }

  if (run.cardType === 'url_summary') {
    return (
      <div className="space-y-3 text-sm text-[#334155]">
        <div className="p-4 rounded-2xl ent-well space-y-1.5">
          <p className="text-[11px] font-mono text-emerald-700 truncate">{String(run.data.url)}</p>
          <p className="text-base font-bold text-[#0F172A]">
            {String(run.data.title || run.data.url)}
          </p>
          <p className="text-xs leading-relaxed">
            {String(run.data.metaDescription || 'No meta description detected.')}
          </p>
        </div>
        {Array.isArray(run.data.colorHints) && run.data.colorHints.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {(run.data.colorHints as string[]).map((hex) => (
              <span
                key={hex}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-900/[0.08] bg-[#F8FAFC] font-mono text-[10px]"
              >
                <span
                  className="w-3 h-3 rounded border border-slate-900/[0.14]"
                  style={{ backgroundColor: hex }}
                />
                {hex}
              </span>
            ))}
          </div>
        )}
        {Array.isArray(run.data.headings) && run.data.headings.length > 0 && (
          <p className="text-xs text-[#475569]">
            <strong className="text-[#334155]">Headings:</strong>{' '}
            {(run.data.headings as string[]).slice(0, 6).join(' · ')}
          </p>
        )}
      </div>
    );
  }

  if (run.cardType === 'claim_evidence') {
    return (
      <div className="space-y-3">
        {(run.data.claims as ClaimEvidenceItem[]).map((claim, idx) => (
          <div key={idx} className="p-4 rounded-2xl ent-well space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-[0.06em] border border-cyan-400/30 bg-cyan-500/10 text-cyan-700">
                {claim.category.replace('_', ' ')}
              </span>
              <span className="text-[10px] font-mono text-[#475569]">Claim #{idx + 1}</span>
            </div>
            <blockquote className="border-l-2 border-cyan-400/50 pl-3 text-sm text-[#0F172A]">
              &ldquo;{claim.quote}&rdquo;
            </blockquote>
            <div className="flex flex-wrap gap-1.5">
              {claim.verificationLinks.map((lnk) => (
                <a
                  key={lnk.label}
                  href={lnk.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2.5 py-1 rounded-lg border border-slate-900/[0.1] bg-[#F3F5FA] text-[11px] font-medium text-cyan-700 hover:border-cyan-400/45 inline-flex items-center gap-1"
                >
                  {lnk.label}
                  <ExternalLink className="w-3 h-3" />
                </a>
              ))}
            </div>
          </div>
        ))}
        <p className="text-[11px] text-amber-700">{String(run.data.disclaimer)}</p>
      </div>
    );
  }

  if (run.cardType === 'doc_preview') {
    return (
      <div className="space-y-3">
        <p className="text-sm font-bold text-[#0F172A]">{String(run.data.title)}</p>
        {(run.data.sections as DocSection[]).slice(0, 4).map((sec, i) => (
          <div key={i} className="p-3.5 rounded-2xl ent-well space-y-2">
            <p className="text-xs font-semibold text-cyan-700">{sec.heading}</p>
            {sec.paragraphs.map((p, pi) => (
              <p key={pi} className="text-xs text-[#334155]">
                {p}
              </p>
            ))}
            {sec.table && (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-900/[0.1] text-[#475569]">
                      {sec.table.headers.map((h, hi) => (
                        <th key={hi} className="py-1.5 pr-3 font-semibold">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-900/[0.08] text-[#334155]">
                    {sec.table.rows.slice(0, 8).map((r, ri) => (
                      <tr key={ri}>
                        {r.map((c, ci) => (
                          <td key={ci} className="py-1.5 pr-3">
                            {c}
                          </td>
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
    );
  }

  if (run.cardType === 'missing_fields') {
    return (
      <div className="space-y-3">
        <p className="text-sm text-[#334155] leading-relaxed">{String(run.data.message)}</p>
        {run.meta.studioHref && (
          <Link
            href={run.meta.studioHref}
            className="aurora-btn inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold"
          >
            Open Studio <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        )}
      </div>
    );
  }

  return <FormattedMarkdown text={String(run.data.content)} />;
}

export default function AgentWorkspace() {
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [entries, setEntries] = useState<ChatEntry[]>([]);
  const [copiedId, setCopiedId] = useState('');
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [entries, loading]);

  const adjustHeight = () => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
  };

  const handleSend = async (override?: string) => {
    const message = (override ?? input).trim();
    if (!message || loading) return;
    const id = `msg-${crypto.randomUUID()}`;
    setEntries((prev) => [...prev, { id, userMessage: message }]);
    if (!override) {
      setInput('');
      if (textareaRef.current) textareaRef.current.style.height = 'auto';
    }
    setLoading(true);
    try {
      const history = entries.slice(-4).flatMap((e) => {
        const turns: Array<{ role: 'user' | 'assistant'; content: string }> = [
          { role: 'user', content: e.userMessage.slice(0, 1200) },
        ];
        if (e.response?.cardType === 'markdown') {
          turns.push({ role: 'assistant', content: String(e.response.data.content || '').slice(0, 1500) });
        }
        return turns;
      });
      const res = await fetch('/api/agent/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message, history }),
      });
      const data = (await res.json().catch(() => null)) as
        | (AgentRunResponse & { error?: string })
        | null;
      if (!res.ok || !data?.cardType) {
        setEntries((prev) =>
          prev.map((e) =>
            e.id === id
              ? { ...e, error: data?.error || 'Could not process that request right now.' }
              : e
          )
        );
        return;
      }
      setEntries((prev) => prev.map((e) => (e.id === id ? { ...e, response: data } : e)));
    } catch {
      setEntries((prev) =>
        prev.map((e) =>
          e.id === id ? { ...e, error: 'Connection error while reaching Astras AI.' } : e
        )
      );
    } finally {
      setLoading(false);
    }
  };

  const copyResponse = async (id: string, response: AgentRunResponse) => {
    const text =
      response.cardType === 'markdown'
        ? String(response.data.content)
        : JSON.stringify(response.data, null, 2);
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    window.setTimeout(() => setCopiedId(''), 1600);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
      {/* Left Sidebar (ChatGPT / Gemini style) */}
      <aside className="lg:col-span-3 ent-panel rounded-[24px] p-4 flex flex-col gap-3 max-h-[760px]">
        <button
          type="button"
          onClick={() => {
            setEntries([]);
            setInput('');
          }}
          className="aurora-btn w-full px-4 py-2.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-2"
        >
          <Plus className="w-4 h-4" />
          New Chat
        </button>

        <div className="pt-2 border-t border-slate-900/[0.08] space-y-1 flex-1 overflow-y-auto pr-0.5">
          <p className="px-2 pb-1.5 text-[10px] font-mono uppercase tracking-[0.16em] text-[#475569]">
            Studios
          </p>
          <Link
            href="/tools/image-studio"
            className="group flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-slate-900/[0.03] transition-colors"
          >
            <StudioMark kind="brand" className="w-5 h-5 shrink-0" />
            <span className="text-xs font-medium text-[#334155] group-hover:text-[#0F172A] truncate flex-1">
              AI Image Studio
            </span>
            <ArrowUpRight className="w-3 h-3 text-[#475569] opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
          </Link>
          <Link
            href="/tools/marketing-studio"
            className="group flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-slate-900/[0.03] transition-colors"
          >
            <StudioMark kind="brand" className="w-5 h-5 shrink-0" />
            <span className="text-xs font-medium text-[#334155] group-hover:text-[#0F172A] truncate flex-1">
              Marketing &amp; Poster Studio
            </span>
            <ArrowUpRight className="w-3 h-3 text-[#475569] opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
          </Link>
          {AGENT_SKILLS.filter((s) => s.studioHref !== '/agent').map((skill) => (
            <Link
              key={skill.id}
              href={skill.studioHref}
              className="group flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-slate-900/[0.03] transition-colors"
            >
              <StudioMark kind={SKILL_MARK[skill.id]} className="w-5 h-5 shrink-0" />
              <span className="text-xs font-medium text-[#334155] group-hover:text-[#0F172A] truncate flex-1">
                {skill.name}
              </span>
              <ArrowUpRight className="w-3 h-3 text-[#475569] opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
            </Link>
          ))}
        </div>

        <div className="p-2.5 rounded-xl border border-emerald-400/20 bg-emerald-500/[0.07] text-[10px] text-emerald-700 flex items-center gap-2">
          <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
          <span>Validated &amp; trace-audited</span>
        </div>
      </aside>

      {/* Main Conversational Canvas (ChatGPT / Gemini Format) */}
      <section className="lg:col-span-9 ent-panel rounded-[26px] flex flex-col h-[calc(100vh-170px)] min-h-[600px] max-h-[760px] overflow-hidden">
        {/* Top Bar */}
        <div className="ent-window-bar px-5 py-3 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <StudioMark kind="agent" className="w-5 h-5" />
            <span className="text-sm font-semibold text-[#0F172A]">Astras AI</span>
            <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-400/25 text-[10px] font-medium text-emerald-700">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
              Online
            </span>
          </div>
          {entries.length > 0 && (
            <button
              type="button"
              onClick={() => setEntries([])}
              className="text-[11px] text-[#475569] hover:text-rose-700 inline-flex items-center gap-1 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear
            </button>
          )}
        </div>

        {/* Scrollable Message Thread */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-6">
          {entries.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center space-y-6 py-6">
              <div className="space-y-3">
                <div className="w-14 h-14 rounded-2xl border border-slate-900/[0.1] bg-[#F8FAFC] shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_12px_40px_rgba(99,102,241,0.25)] flex items-center justify-center mx-auto">
                  <StudioMark kind="agent" className="w-8 h-8" />
                </div>
                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A]">
                  How can I help <span className="aurora-text">today?</span>
                </h2>
                <p className="text-xs sm:text-sm text-[#475569] max-w-md mx-auto">
                  Ask anything, audit a website, verify claims, format spreadsheets, or jump straight
                  into a studio.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 w-full max-w-2xl text-left">
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s.title}
                    type="button"
                    onClick={() => void handleSend(s.command)}
                    className="group p-3.5 rounded-2xl border border-slate-900/[0.08] bg-[#F8FAFC]/80 hover:border-cyan-400/40 hover:bg-[#F3F5FA] transition-all space-y-1.5"
                  >
                    <StudioMark kind={s.kind} className="w-5 h-5" />
                    <p className="text-xs font-semibold text-[#0F172A] group-hover:text-cyan-700 transition-colors">
                      {s.title}
                    </p>
                    <p className="text-[11px] text-[#475569]">{s.desc}</p>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="max-w-3xl mx-auto space-y-6">
              {entries.map((entry) => (
                <div key={entry.id} className="space-y-4">
                  {/* User Message Bubble (right-aligned like ChatGPT/Gemini) */}
                  <div className="flex justify-end">
                    <div className="max-w-[85%] px-4 py-2.5 rounded-2xl rounded-tr-sm bg-[#F3F5FA] border border-slate-900/[0.1] text-sm text-[#0F172A] whitespace-pre-wrap leading-relaxed">
                      {entry.userMessage}
                    </div>
                  </div>

                  {/* Assistant Reply (left-aligned with clean avatar) */}
                  <div className="flex items-start gap-3">
                    <div className="w-8 h-8 rounded-xl border border-slate-900/[0.1] bg-[#F8FAFC] flex items-center justify-center shrink-0 mt-0.5">
                      <StudioMark
                        kind={entry.response ? SKILL_MARK[entry.response.skillId] : 'agent'}
                        className="w-5 h-5"
                      />
                    </div>
                    <div className="flex-1 min-w-0 space-y-2.5">
                      {entry.error ? (
                        <div
                          role="alert"
                          className="p-3 rounded-xl border border-amber-500/35 bg-amber-500/10 text-amber-700 text-xs flex items-start gap-2"
                        >
                          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                          <span>{entry.error}</span>
                        </div>
                      ) : entry.response ? (
                        <>
                          <AssistantPayload run={entry.response} />
                          <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-[#475569]">
                            <button
                              type="button"
                              onClick={() => void copyResponse(entry.id, entry.response!)}
                              className="inline-flex items-center gap-1 hover:text-[#0F172A] transition-colors"
                            >
                              {copiedId === entry.id ? (
                                <Check className="w-3.5 h-3.5 text-emerald-700" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                              {copiedId === entry.id ? 'Copied' : 'Copy'}
                            </button>
                            {entry.response.meta.studioHref &&
                              entry.response.meta.studioHref !== '/agent' && (
                                <Link
                                  href={entry.response.meta.studioHref}
                                  className="text-cyan-700 hover:text-[#0F172A] inline-flex items-center gap-1 transition-colors"
                                >
                                  Open Studio <ArrowRight className="w-3 h-3" />
                                </Link>
                              )}
                            <span className="font-mono text-[10px] opacity-80">
                              {entry.response.meta.provider}
                            </span>
                            <details className="inline">
                              <summary className="cursor-pointer hover:text-[#334155] list-none inline">
                                Trace ({entry.response.trace.length})
                              </summary>
                              <ul className="mt-2 space-y-1 pl-3 border-l border-slate-900/[0.1] font-mono text-[10px]">
                                {entry.response.trace.map((t, i) => (
                                  <li key={i}>
                                    [{t.status}] {t.step} {t.detail ? `— ${t.detail}` : ''}
                                  </li>
                                ))}
                              </ul>
                            </details>
                          </div>
                        </>
                      ) : (
                        <div className="flex items-center gap-2 text-xs text-[#475569] py-1.5">
                          <Loader2 className="w-4 h-4 animate-spin text-cyan-700" />
                          <span>Thinking…</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ))}
              <div ref={bottomRef} />
            </div>
          )}
        </div>

        {/* Bottom-Docked Floating Composer */}
        <div className="px-4 sm:px-8 pb-4 pt-2 border-t border-slate-900/[0.08] bg-[#F8FAFC]/90 shrink-0">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSend();
            }}
            className="max-w-3xl mx-auto"
          >
            <div className="flex items-end gap-2 p-2 pl-4 rounded-2xl border border-slate-900/[0.1] bg-[#F3F5FA] focus-within:border-cyan-400/50 transition-colors shadow-[0_8px_30px_rgba(15,23,42,0.08)]">
              <textarea
                ref={textareaRef}
                rows={1}
                placeholder="Message Astras AI or type /seo, /fetch, /verify, /doc, /rag…"
                value={input}
                onChange={(e) => {
                  setInput(e.target.value);
                  adjustHeight();
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void handleSend();
                  }
                }}
                className="flex-1 bg-transparent py-2 text-sm text-[#0F172A] placeholder-[#64748B]/70 resize-none focus:outline-none max-h-[140px] leading-relaxed"
              />
              <button
                type="submit"
                disabled={loading || !input.trim()}
                aria-label="Send message"
                className="aurora-btn w-9 h-9 rounded-xl flex items-center justify-center shrink-0 disabled:opacity-40"
              >
                {loading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <ArrowUp className="w-4 h-4" />
                )}
              </button>
            </div>
            <p className="text-[10px] text-[#475569]/80 text-center mt-2">
              Enter to send · Shift+Enter for new line · Outputs may vary; verify important details.
            </p>
          </form>
        </div>
      </section>
    </div>
  );
}
