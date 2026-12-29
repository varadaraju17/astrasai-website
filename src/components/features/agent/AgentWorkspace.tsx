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
  LayoutGrid,
  Loader2,
  Plus,
  ShieldCheck,
  Square,
  Trash2,
  X,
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

const SHORT_SKILL_LABEL: Partial<Record<AgentSkillId, string>> = {
  seo_snapshot: 'SEO Snapshot',
  invoice_auditor: 'Invoice Auditor',
  brand_snapshot: 'Brand Snapshot',
  rag_sandbox: 'RAG Sandbox',
  website_builder: 'Website Builder',
};

const SUGGESTIONS: Array<{
  title: string;
  desc: string;
  command: string;
  kind: 'seo' | 'brand' | 'evidence' | 'docs' | 'invoice' | 'rag';
}> = [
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
    command:
      '/verify Sample draft: onboarding takes 3 business days and refunds are reviewed within 7 business days.',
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
  {
    title: 'Generate an HD image (Sign in)',
    desc: 'Studio visuals right in chat',
    command:
      'generate an image of a calm minimalist architectural courtyard with warm natural light',
    kind: 'brand',
  },
];

interface ChatEntry {
  id: string;
  userMessage: string;
  response?: AgentRunResponse;
  error?: string;
  requiresAuth?: boolean;
  requiresConsent?: boolean;
  studioHref?: string;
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
          className="px-1.5 py-0.5 rounded bg-slate-100 font-mono text-[11px] text-cyan-800"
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
    <div className="space-y-2.5 text-sm text-[#1E293B] leading-relaxed">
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
          <div className="w-14 h-14 rounded-2xl border border-emerald-200 bg-emerald-50 flex flex-col items-center justify-center shrink-0">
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
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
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
            className="px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-[#1E293B] hover:border-cyan-200 inline-flex items-center gap-1.5"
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
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 font-mono text-[10px]"
              >
                <span
                  className="w-3 h-3 rounded border border-slate-300"
                  style={{ backgroundColor: hex }}
                />
                {hex}
              </span>
            ))}
          </div>
        )}
        {Array.isArray(run.data.headings) && run.data.headings.length > 0 && (
          <p className="text-xs text-[#475569]">
            <strong className="text-[#1E293B]">Headings:</strong>{' '}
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
              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-[0.06em] border border-cyan-200 bg-cyan-50 text-cyan-800">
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
                  className="px-2.5 py-1 rounded-lg border border-slate-200/90 bg-white text-[11px] font-medium text-sky-700 hover:border-sky-300 inline-flex items-center gap-1 shadow-sm"
                >
                  {lnk.label}
                  <ExternalLink className="w-3 h-3" />
                </a>
              ))}
            </div>
          </div>
        ))}
        <p className="text-[11px] text-amber-800/90">{String(run.data.disclaimer)}</p>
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
                    <tr className="border-b border-slate-200 text-slate-500">
                      {sec.table.headers.map((h, hi) => (
                        <th key={hi} className="py-1.5 pr-3 font-semibold">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-[#1E293B]">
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

function formatRunAsText(response: AgentRunResponse): string {
  if (response.cardType === 'markdown') {
    return String(response.data.content || '');
  }
  if (response.cardType === 'image_card') {
    return String(response.data.usedPrompt || response.data.prompt || 'Generated image');
  }
  if (response.cardType === 'seo_scorecard') {
    const lines = [
      `SEO Audit: ${String(response.data.url || '')}`,
      `Score: ${String(response.data.totalScore ?? '')}/100 (Grade ${String(response.data.grade || '')})`,
      `Word Count: ${String(response.data.wordCount ?? '')}`,
    ];
    const fixes = Array.isArray(response.data.topFixes) ? (response.data.topFixes as string[]) : [];
    if (fixes.length > 0) {
      lines.push('', 'Priority Improvements:', ...fixes.map((fix) => `- ${fix}`));
    }
    return lines.join('\n');
  }
  if (response.cardType === 'url_summary') {
    const lines = [
      String(response.data.title || response.data.url || ''),
      String(response.data.url || ''),
      String(response.data.metaDescription || ''),
    ].filter(Boolean);
    const headings = Array.isArray(response.data.headings)
      ? (response.data.headings as string[])
      : [];
    if (headings.length > 0) {
      lines.push('', 'Headings:', ...headings.slice(0, 8).map((h) => `- ${h}`));
    }
    const colors = Array.isArray(response.data.colorHints)
      ? (response.data.colorHints as string[])
      : [];
    if (colors.length > 0) {
      lines.push('', `Colors: ${colors.join(', ')}`);
    }
    return lines.join('\n');
  }
  if (response.cardType === 'claim_evidence') {
    const claims = Array.isArray(response.data.claims)
      ? (response.data.claims as ClaimEvidenceItem[])
      : [];
    const lines = claims.map(
      (claim, idx) =>
        `Claim #${idx + 1} (${claim.category.replace('_', ' ')}): "${claim.quote}"\n` +
        claim.verificationLinks.map((lnk) => `- ${lnk.label}: ${lnk.url}`).join('\n')
    );
    if (response.data.disclaimer) lines.push('', String(response.data.disclaimer));
    return lines.join('\n\n');
  }
  if (response.cardType === 'doc_preview') {
    const sections = Array.isArray(response.data.sections)
      ? (response.data.sections as DocSection[])
      : [];
    const lines: string[] = [String(response.data.title || 'Document Preview')];
    for (const sec of sections) {
      lines.push('', `## ${sec.heading}`);
      for (const p of sec.paragraphs) lines.push(p);
      if (sec.bullets.length > 0) lines.push(...sec.bullets.map((b) => `- ${b}`));
      if (sec.table) {
        lines.push(
          `| ${sec.table.headers.join(' | ')} |`,
          `| ${sec.table.headers.map(() => '---').join(' | ')} |`,
          ...sec.table.rows.map((r) => `| ${r.join(' | ')} |`)
        );
      }
    }
    return lines.join('\n');
  }
  if (response.cardType === 'missing_fields') {
    return String(response.data.message || '');
  }
  return Object.entries(response.data)
    .map(([k, v]) => `${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`)
    .join('\n');
}

export default function AgentWorkspace() {
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [entries, setEntries] = useState<ChatEntry[]>([]);
  const [copiedId, setCopiedId] = useState('');
  const [copyErrorId, setCopyErrorId] = useState('');
  const [mobileStudiosOpen, setMobileStudiosOpen] = useState(false);
  const threadRef = useRef<HTMLDivElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const stickToBottomRef = useRef(true);

  useEffect(() => {
    if (stickToBottomRef.current) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [entries, loading]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!mobileStudiosOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileStudiosOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileStudiosOpen]);

  const handleThreadScroll = () => {
    const el = threadRef.current;
    if (!el) return;
    stickToBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 96;
  };

  const stopRequest = () => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setLoading(false);
    setEntries((prev) =>
      prev.map((e) => (!e.response && !e.error ? { ...e, error: 'Request stopped.' } : e))
    );
  };

  const clearSession = (resetInput = false) => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setLoading(false);
    setEntries([]);
    stickToBottomRef.current = true;
    if (resetInput) {
      setInput('');
      if (textareaRef.current) textareaRef.current.style.height = 'auto';
    }
  };

  const adjustHeight = () => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
  };

  const handleSend = async (override?: string, consentFreeTierAi = false) => {
    const message = (override ?? input).trim();
    if (!message || loading) return;
    const id = `msg-${crypto.randomUUID()}`;
    const controller = new AbortController();
    abortControllerRef.current = controller;
    stickToBottomRef.current = true;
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
          turns.push({
            role: 'assistant',
            content: String(e.response.data.content || '').slice(0, 1500),
          });
        }
        return turns;
      });
      const res = await fetch('/api/agent/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message,
          history,
          ...(consentFreeTierAi ? { consentFreeTierAi: true } : {}),
        }),
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      const data = (await res.json().catch(() => null)) as
        | (AgentRunResponse & {
            error?: string;
            requiresAuth?: boolean;
            requiresConsent?: boolean;
            studioHref?: string;
            retryAfter?: number;
            underMaintenance?: boolean;
          })
        | null;
      if (controller.signal.aborted) return;
      if (!res.ok || !data?.cardType) {
        const retryHeader = res.headers.get('Retry-After');
        const waitSec =
          typeof data?.retryAfter === 'number' && data.retryAfter > 0
            ? data.retryAfter
            : retryHeader && Number.isFinite(Number(retryHeader)) && Number(retryHeader) > 0
              ? Number(retryHeader)
              : null;
        const baseError = data?.underMaintenance
          ? data.error || 'AI service is temporarily paused for maintenance.'
          : data?.error || 'Could not process that request right now.';
        const suffix =
          waitSec && (res.status === 429 || data?.underMaintenance)
            ? ` Please retry in ${waitSec}s.`
            : '';
        setEntries((prev) =>
          prev.map((e) =>
            e.id === id
              ? {
                  ...e,
                  error: `${baseError}${suffix}`,
                  requiresAuth: Boolean(data?.requiresAuth || res.status === 401),
                  requiresConsent: Boolean(data?.requiresConsent),
                  studioHref: data?.studioHref,
                }
              : e
          )
        );
        return;
      }
      setEntries((prev) => prev.map((e) => (e.id === id ? { ...e, response: data } : e)));
    } catch {
      if (controller.signal.aborted) return;
      setEntries((prev) =>
        prev.map((e) =>
          e.id === id ? { ...e, error: 'Connection error while reaching Astras AI.' } : e
        )
      );
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
        setLoading(false);
      }
    }
  };

  const copyResponse = async (id: string, response: AgentRunResponse) => {
    const text = formatRunAsText(response);
    try {
      await navigator.clipboard.writeText(text);
      setCopyErrorId('');
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? '' : prev)), 1600);
    } catch {
      setCopiedId('');
      setCopyErrorId(id);
      window.setTimeout(() => setCopyErrorId((prev) => (prev === id ? '' : prev)), 2000);
    }
  };

  return (
    <div className="flex h-full w-full overflow-hidden bg-[#EFF5F7] dark:bg-[#071921]">
      {/* Left Sidebar — Aurora Porcelain Rail */}
      <aside className="hidden md:flex w-[248px] shrink-0 h-full border-r border-[#07212B]/10 dark:border-white/10 porcelain-sidebar dark:bg-[#091D26]/95 flex-col">
        <div className="p-3.5 border-b border-[#07212B]/10 dark:border-white/10 shrink-0">
          <button
            type="button"
            onClick={() => clearSession(true)}
            className="w-full px-3 py-2 rounded-xl bg-[#07212B] hover:bg-[#0C7C92] dark:bg-[#18C4D8] dark:text-[#07212B] dark:hover:bg-[#7BE5F2] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0C7C92]"
          >
            <Plus className="w-3.5 h-3.5" />
            New Session
          </button>
        </div>

        <div className="p-3 space-y-1 flex-1 min-h-0 overflow-y-auto">
          <p className="px-2.5 pb-1.5 text-[10px] font-mono uppercase tracking-[0.14em] text-slate-500">
            Studios
          </p>
          <Link
            href="/tools/image-studio"
            className="group flex items-center gap-2.5 px-2.5 py-2 rounded-xl border border-transparent hover:border-[#0C7C92]/25 hover:bg-white dark:hover:bg-[#102F3D] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0C7C92]"
          >
            <span className="w-6 h-6 rounded-lg bg-[#EDF4F6] border border-[#07212B]/10 dark:bg-[#102F3D] dark:border-white/10 flex items-center justify-center shrink-0">
              <StudioMark kind="brand" className="w-3.5 h-3.5" />
            </span>
            <span className="text-[13px] font-medium text-[#2D4652] group-hover:text-[#0C7C92] truncate flex-1">
              AI Image Studio
            </span>
            <ArrowUpRight className="w-3 h-3 text-[#0C7C92] opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
          </Link>
          <Link
            href="/tools/marketing-studio"
            className="group flex items-center gap-2.5 px-2.5 py-2 rounded-xl border border-transparent hover:border-[#0C7C92]/25 hover:bg-white dark:hover:bg-[#102F3D] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0C7C92]"
          >
            <span className="w-6 h-6 rounded-lg bg-[#EDF4F6] border border-[#07212B]/10 dark:bg-[#102F3D] dark:border-white/10 flex items-center justify-center shrink-0">
              <StudioMark kind="brand" className="w-3.5 h-3.5" />
            </span>
            <span className="text-[13px] font-medium text-[#2D4652] group-hover:text-[#0C7C92] truncate flex-1">
              Marketing Studio
            </span>
            <ArrowUpRight className="w-3 h-3 text-[#0C7C92] opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
          </Link>
          {AGENT_SKILLS.filter((s) => s.studioHref !== '/agent').map((skill) => {
            const hoverClass = 'hover:border-[#0C7C92]/25 dark:hover:border-[#22D3EE]/30';
            const iconBg =
              'bg-[#EDF4F6] border-[#07212B]/10 dark:bg-[#102F3D] dark:border-white/10';
            const textHover = 'group-hover:text-[#0C7C92] dark:group-hover:text-[#67E8F9]';
            return (
              <Link
                key={skill.id}
                href={skill.studioHref}
                className={`group flex items-center gap-2.5 px-2.5 py-2 rounded-xl border border-transparent hover:bg-white dark:hover:bg-[#102F3D] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0C7C92] ${hoverClass}`}
              >
                <span
                  className={`w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 ${iconBg}`}
                >
                  <StudioMark kind={SKILL_MARK[skill.id]} className="w-3.5 h-3.5" />
                </span>
                <span
                  className={`text-[13px] font-medium text-slate-700 truncate flex-1 ${textHover}`}
                >
                  {SHORT_SKILL_LABEL[skill.id] ?? skill.name}
                </span>
                <ArrowUpRight className="w-3 h-3 text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
              </Link>
            );
          })}
        </div>

        <div className="p-3 border-t border-slate-200/80 shrink-0">
          <div className="px-3 py-2 rounded-xl porcelain-mint text-[11px] text-slate-700 flex items-center gap-2">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span className="truncate">Validated &amp; trace-audited</span>
          </div>
        </div>
      </aside>

      {/* Main Single-Screen Conversational Stage */}
      <section className="flex-1 min-w-0 h-full flex flex-col canvas-teal grid-blueprint dark:bg-[#06161D] overflow-hidden">
        {/* Crisp 48px Top Bar */}
        <div className="h-12 px-4 sm:px-5 border-b border-[#07212B]/10 dark:border-white/10 flex items-center justify-between gap-3 shrink-0 bg-white dark:bg-[#091D26]/95">
          <div className="flex items-center gap-2.5 min-w-0">
            <StudioMark kind="agent" className="w-4 h-4 shrink-0" />
            <h1 className="text-[13px] font-semibold text-[#07212B] dark:text-[#EDF6F8] truncate">
              Astras AI Agent
            </h1>
            <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 dark:bg-emerald-500/15 dark:border-emerald-400/30 text-[10px] font-medium text-emerald-700 dark:text-emerald-200 shrink-0">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 dark:bg-emerald-400" />
              Online
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileStudiosOpen(true)}
              aria-label="Open studios menu"
              className="md:hidden px-2.5 py-1 rounded-lg border border-[#07212B]/15 dark:border-white/15 bg-white dark:bg-[#143947] text-[11px] font-semibold text-[#07212B] dark:text-[#EDF6F8] inline-flex items-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0C7C92]"
            >
              <LayoutGrid className="w-3.5 h-3.5 text-[#0C7C92] dark:text-[#18C4D8]" />
              Studios
            </button>
            <button
              type="button"
              onClick={() => clearSession(true)}
              className="md:hidden px-2.5 py-1 rounded-lg border border-[#07212B]/15 dark:border-white/15 text-[11px] font-medium text-[#07212B] dark:text-[#EDF6F8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0C7C92]"
            >
              New
            </button>
            {entries.length > 0 && (
              <button
                type="button"
                onClick={() => clearSession(false)}
                className="text-[12px] text-[#4F6E79] dark:text-[#A9C2CA] hover:text-rose-600 inline-flex items-center gap-1 rounded-md px-1 py-0.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0C7C92]"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Clear
              </button>
            )}
          </div>
        </div>

        {/* Scrollable Message Thread */}
        <div
          ref={threadRef}
          onScroll={handleThreadScroll}
          className="flex-1 overflow-y-auto px-4 sm:px-8 py-6"
        >
          {entries.length === 0 ? (
            <div className="min-h-full flex flex-col items-center justify-center text-center space-y-5 py-4 max-w-3xl mx-auto">
              <div className="space-y-2.5">
                <div className="studio-panel w-12 h-12 rounded-2xl bg-white dark:bg-[#143947] flex items-center justify-center mx-auto">
                  <StudioMark kind="agent" className="w-7 h-7" />
                </div>
                <h2 className="text-3xl sm:text-4xl font-bold tracking-[-0.035em] text-[#07212B] dark:text-[#ECF6F9]">
                  How can I help{' '}
                  <span className="font-editorial italic font-normal text-[#0A748A] dark:text-[#22D3EE]">
                    today?
                  </span>
                </h2>
                <p className="text-xs sm:text-sm text-[#4B6470] dark:text-[#A9C2CA] max-w-md mx-auto">
                  Ask anything, audit a website, verify claims, format spreadsheets, or jump into a
                  studio.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 w-full text-left">
                {SUGGESTIONS.map((s, idx) => (
                  <button
                    key={s.title}
                    type="button"
                    onClick={() => void handleSend(s.command)}
                    onPointerMove={(e) => {
                      const r = e.currentTarget.getBoundingClientRect();
                      e.currentTarget.style.setProperty('--mx', `${e.clientX - r.left}px`);
                      e.currentTarget.style.setProperty('--my', `${e.clientY - r.top}px`);
                    }}
                    style={{ animationDelay: `${idx * 38}ms` }}
                    className="studio-panel studio-spot-card motion-enter-up group p-4 rounded-2xl bg-white dark:bg-[#0D2A36] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0C7C92] space-y-1.5"
                  >
                    <div className="w-7 h-7 rounded-lg bg-[#F1F6F8] border border-[#07212B]/10 flex items-center justify-center dark:bg-[#143947] dark:border-white/10">
                      <StudioMark kind={s.kind} className="w-4 h-4" />
                    </div>
                    <p className="text-xs font-semibold text-[#07212B] dark:text-[#EDF6F8] group-hover:text-[#0A748A] dark:group-hover:text-[#22D3EE] transition-colors">
                      {s.title}
                    </p>
                    <p className="text-[11px] text-[#4B6470] dark:text-[#A9C2CA]">{s.desc}</p>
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
                    <div className="max-w-[85%] px-4 py-2.5 rounded-2xl rounded-tr-sm bg-[#07212B] text-white text-sm whitespace-pre-wrap leading-relaxed shadow-sm">
                      {entry.userMessage}
                    </div>
                  </div>

                  {/* Assistant Reply (left-aligned with clean avatar) */}
                  <div className="flex items-start gap-3">
                    <div className="w-8 h-8 rounded-xl border border-slate-200/80 bg-white shadow-sm flex items-center justify-center shrink-0 mt-0.5">
                      <StudioMark
                        kind={entry.response ? SKILL_MARK[entry.response.skillId] : 'agent'}
                        className="w-5 h-5"
                      />
                    </div>
                    <div className="flex-1 min-w-0 space-y-2.5">
                      {entry.error ? (
                        <div
                          role="alert"
                          className="p-3.5 rounded-2xl border border-amber-200 bg-amber-50 text-amber-900 text-xs space-y-2.5"
                        >
                          <div className="flex items-start gap-2">
                            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
                            <span>{entry.error}</span>
                          </div>
                          {(entry.requiresAuth || entry.requiresConsent || entry.studioHref) && (
                            <div className="flex flex-wrap items-center gap-2 pl-6">
                              {entry.requiresAuth && (
                                <Link
                                  href="/login?next=/agent"
                                  className="btn-petrol px-3 py-1.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1"
                                >
                                  Sign In to Continue <ArrowRight className="w-3 h-3" />
                                </Link>
                              )}
                              {entry.requiresConsent && (
                                <button
                                  type="button"
                                  disabled={loading}
                                  onClick={() => void handleSend(entry.userMessage, true)}
                                  className="btn-petrol px-3 py-1.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 disabled:opacity-50"
                                >
                                  Confirm &amp; Retry <ArrowRight className="w-3 h-3" />
                                </button>
                              )}
                              {entry.studioHref && entry.studioHref !== '/agent' && (
                                <Link
                                  href={entry.studioHref}
                                  className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-800 hover:border-sky-300 text-[11px] font-semibold inline-flex items-center gap-1"
                                >
                                  Open Studio <ArrowUpRight className="w-3 h-3" />
                                </Link>
                              )}
                            </div>
                          )}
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
                              {copiedId === entry.id
                                ? 'Copied'
                                : copyErrorId === entry.id
                                  ? 'Copy failed'
                                  : 'Copy'}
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
                              <ul className="mt-2 space-y-1 pl-3 border-l border-slate-200 font-mono text-[10px]">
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

        {/* Bottom-Docked Floating Glass Composer */}
        <div className="px-4 sm:px-8 pb-4 pt-2 shrink-0 bg-gradient-to-t from-[#EFF5F7] via-[#EFF5F7]/85 to-transparent dark:from-[#06161D] dark:via-[#06161D]/85">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSend();
            }}
            className="max-w-3xl mx-auto"
          >
            <div className="studio-panel flex items-end gap-2 p-2 pl-4 rounded-2xl bg-white dark:bg-[#0B232E] focus-within:ring-2 focus-within:ring-[#0C7C92]/40 transition-shadow shadow-[0_2px_6px_rgba(7,33,43,0.05),0_16px_36px_-18px_rgba(7,33,43,0.2)]">
              <textarea
                ref={textareaRef}
                rows={1}
                placeholder="Ask anything or type /seo, /fetch, /verify, /doc, /audit…"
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
                className="flex-1 bg-transparent py-2 text-base sm:text-sm text-[#07212B] dark:text-[#EDF6F8] placeholder-[#5B7883] dark:placeholder-[#8FB0BA] resize-none focus:outline-none max-h-[140px] leading-relaxed"
              />
              {loading ? (
                <button
                  type="button"
                  onClick={stopRequest}
                  aria-label="Stop generating"
                  className="w-9 h-9 rounded-lg bg-rose-600 hover:bg-rose-700 text-white flex items-center justify-center shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!input.trim()}
                  aria-label="Send message"
                  className="w-9 h-9 rounded-lg bg-[#07212B] hover:bg-[#0C7C92] dark:bg-[#18C4D8] dark:text-[#07212B] dark:hover:bg-[#7BE5F2] text-white flex items-center justify-center shrink-0 disabled:opacity-35 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0C7C92]"
                >
                  <ArrowUp className="w-4 h-4" />
                </button>
              )}
            </div>
            <p className="text-[10px] text-[#5B7883] dark:text-[#8FB0BA] text-center mt-1.5">
              Enter to send · Shift+Enter for new line · Verify important details.
            </p>
          </form>
        </div>
      </section>

      {/* Mobile Studios Slide-Over Drawer */}
      {mobileStudiosOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Studios navigation"
          className="md:hidden fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex"
          onClick={() => setMobileStudiosOpen(false)}
        >
          <div
            className="w-[280px] max-w-[85vw] h-full porcelain-sidebar border-r border-slate-200 flex flex-col shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-slate-200/80 flex items-center justify-between">
              <span className="text-xs font-mono font-semibold uppercase tracking-[0.14em] text-slate-600">
                Studios
              </span>
              <button
                type="button"
                aria-label="Close studios menu"
                onClick={() => setMobileStudiosOpen(false)}
                className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 space-y-1 flex-1 overflow-y-auto">
              <Link
                href="/tools/image-studio"
                onClick={() => setMobileStudiosOpen(false)}
                className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl bg-white/80 border border-slate-200/70 text-[13px] font-medium text-slate-800"
              >
                <StudioMark kind="brand" className="w-4 h-4 shrink-0" />
                <span>AI Image Studio</span>
              </Link>
              <Link
                href="/tools/marketing-studio"
                onClick={() => setMobileStudiosOpen(false)}
                className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl bg-white/80 border border-slate-200/70 text-[13px] font-medium text-slate-800"
              >
                <StudioMark kind="brand" className="w-4 h-4 shrink-0" />
                <span>Marketing Studio</span>
              </Link>
              {AGENT_SKILLS.filter((s) => s.studioHref !== '/agent').map((skill) => (
                <Link
                  key={skill.id}
                  href={skill.studioHref}
                  onClick={() => setMobileStudiosOpen(false)}
                  className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-white text-[13px] font-medium text-slate-700"
                >
                  <StudioMark kind={SKILL_MARK[skill.id]} className="w-4 h-4 shrink-0" />
                  <span className="truncate">{skill.name}</span>
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
