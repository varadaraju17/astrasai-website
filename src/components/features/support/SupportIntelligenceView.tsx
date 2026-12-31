'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Bot,
  Copy,
  Download,
  Inbox,
  Lightbulb,
  RefreshCw,
  Search,
} from 'lucide-react';
import { useAuth } from '@/components/features/auth/AuthContext';
import {
  buildFaqMarkdownExport,
  extractFaqSuggestionsFromLeads,
  summarizeSupportMetrics,
  type SupportLeadRecord,
  type SupportUnansweredRecord,
  type SupportWidgetRecord,
} from '@/lib/v5/supportIntelligence';

interface WorkspaceOption {
  workspace: { id: string; name: string };
  role: string;
}

type SupportTab = 'widgets' | 'inbox' | 'faqs';

export function SupportIntelligenceView() {
  const { profile, loading: authLoading } = useAuth();
  const [workspaces, setWorkspaces] = useState<WorkspaceOption[]>([]);
  const [selectedWorkspaceId, setSelectedWorkspaceId] = useState('');
  const [widgets, setWidgets] = useState<SupportWidgetRecord[]>([]);
  const [leads, setLeads] = useState<SupportLeadRecord[]>([]);
  const [unanswered, setUnanswered] = useState<SupportUnansweredRecord[]>([]);
  const [tab, setTab] = useState<SupportTab>('widgets');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const loadSupportData = useCallback(
    async (enterpriseWorkspaceId?: string) => {
      if (!profile) return;
      setLoading(true);
      setError(null);
      try {
        const qs = enterpriseWorkspaceId
          ? `?enterpriseWorkspaceId=${encodeURIComponent(enterpriseWorkspaceId)}`
          : '';
        const [wRes, lRes, uRes] = await Promise.all([
          fetch(`/api/tools/rag-widgets${qs}`, { cache: 'no-store' }),
          fetch(`/api/tools/rag-leads${qs}`, { cache: 'no-store' }),
          fetch(`/api/tools/rag-unanswered${qs}`, { cache: 'no-store' }),
        ]);
        if (!wRes.ok && !lRes.ok && !uRes.ok) {
          throw new Error('Could not load support widgets, leads, or unanswered chats.');
        }
        if (wRes.ok) {
          const wData = (await wRes.json()) as { widgets?: SupportWidgetRecord[] };
          setWidgets(wData.widgets ?? []);
        }
        if (lRes.ok) {
          const lData = (await lRes.json()) as { leads?: SupportLeadRecord[] };
          setLeads(lData.leads ?? []);
        }
        if (uRes.ok) {
          const uData = (await uRes.json()) as { unanswered?: SupportUnansweredRecord[] };
          setUnanswered(uData.unanswered ?? []);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to load support telemetry.');
      } finally {
        setLoading(false);
      }
    },
    [profile]
  );

  useEffect(() => {
    if (authLoading || !profile) return;
    let active = true;
    (async () => {
      try {
        const res = await fetch('/api/workspaces', { cache: 'no-store' });
        if (res.ok && active) {
          const data = (await res.json()) as { workspaces?: WorkspaceOption[] };
          const list = data.workspaces ?? [];
          setWorkspaces(list);
          const firstId = list[0]?.workspace.id ?? '';
          setSelectedWorkspaceId(firstId);
          await loadSupportData(firstId || undefined);
          return;
        }
      } catch {
        // Fall through to personal scope
      }
      if (active) await loadSupportData(undefined);
    })();
    return () => {
      active = false;
    };
  }, [authLoading, profile, loadSupportData]);

  const metrics = useMemo(
    () => summarizeSupportMetrics(widgets, leads, unanswered),
    [widgets, leads, unanswered]
  );
  const faqSuggestions = useMemo(
    () => extractFaqSuggestionsFromLeads(leads, unanswered),
    [leads, unanswered]
  );
  const filteredLeads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return leads;
    return leads.filter(
      (lead) =>
        (lead.name ?? '').toLowerCase().includes(q) ||
        (lead.email ?? '').toLowerCase().includes(q) ||
        (lead.summary ?? '').toLowerCase().includes(q)
    );
  }, [leads, searchQuery]);
  const filteredUnanswered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return unanswered;
    return unanswered.filter((item) => item.question.toLowerCase().includes(q));
  }, [unanswered, searchQuery]);

  const handleCopyFaq = async () => {
    try {
      await navigator.clipboard.writeText(buildFaqMarkdownExport(faqSuggestions));
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setError('Clipboard unavailable in this browser context.');
    }
  };

  const handleDownloadFaq = () => {
    const blob = new Blob([buildFaqMarkdownExport(faqSuggestions)], {
      type: 'text/markdown;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'astras-support-faq-draft.md';
    a.click();
    URL.revokeObjectURL(url);
  };

  if (authLoading) {
    return (
      <div className="rounded-2xl border border-[#07212B]/10 bg-white/75 p-6 text-sm text-[#4A6B78]">
        Loading Astras Support…
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="rounded-2xl border border-[#07212B]/10 bg-white/80 p-6">
        <h2 className="text-base font-semibold text-[#07212B]">
          Sign in to open Astras Support Intelligence
        </h2>
        <p className="mt-1 text-sm text-[#4A6B78]">
          Monitor deployed RAG support widgets, review human handoff & unanswered inquiries, and
          export FAQ gap suggestions.
        </p>
        <Link
          href="/tools/rag-sandbox"
          className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-[#0C7C92] px-4 py-2 text-xs font-semibold text-white hover:bg-[#096477]"
        >
          Open Knowledge Hub
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Real metrics only — no fabricated CSAT or conversation totals */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          { label: 'Deployed widgets', value: metrics.totalWidgets, icon: Bot },
          { label: 'Active widgets', value: metrics.activeWidgets, icon: Bot },
          { label: 'Unanswered / leads', value: metrics.totalLeadsAndFollowUps, icon: Inbox },
          { label: 'FAQ gap topics', value: metrics.faqGapCount, icon: Lightbulb },
        ].map((stat) => {
          const Icon = stat.icon;
          return (
            <div
              key={stat.label}
              className="rounded-2xl border border-[#07212B]/10 bg-white/80 p-4"
            >
              <div className="flex items-center justify-between text-xs text-[#4A6B78]">
                <span>{stat.label}</span>
                <Icon className="h-4 w-4 text-[#0C7C92]" aria-hidden="true" />
              </div>
              <p className="mt-2 text-2xl font-bold text-[#07212B]">{stat.value}</p>
            </div>
          );
        })}
      </div>

      <div className="flex flex-col gap-3 rounded-2xl border border-[#07212B]/10 bg-white/80 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div role="tablist" aria-label="Support intelligence tabs" className="flex flex-wrap gap-2">
          {[
            { id: 'widgets' as const, label: 'Widgets' },
            { id: 'inbox' as const, label: 'Unanswered & leads' },
            { id: 'faqs' as const, label: 'FAQ gap suggestions' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                tab === t.id
                  ? 'bg-[#0C7C92] text-white'
                  : 'border border-[#07212B]/15 bg-[#EDF4F6] text-[#07212B] hover:border-[#0C7C92]/40'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {workspaces.length > 0 && (
            <select
              aria-label="Select workspace"
              value={selectedWorkspaceId}
              onChange={(e) => {
                const next = e.target.value;
                setSelectedWorkspaceId(next);
                void loadSupportData(next || undefined);
              }}
              className="rounded-xl border border-[#07212B]/15 bg-white px-3 py-1.5 text-xs text-[#07212B] focus:border-[#0C7C92] focus:outline-none"
            >
              {workspaces.map((ws) => (
                <option key={ws.workspace.id} value={ws.workspace.id}>
                  {ws.workspace.name}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadSupportData(selectedWorkspaceId || undefined)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#07212B]/15 bg-white px-3 py-1.5 text-xs font-semibold text-[#07212B] hover:border-[#0C7C92]/40 disabled:opacity-60"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800"
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {tab === 'widgets' && (
        <div className="space-y-3">
          {widgets.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#07212B]/20 bg-white/70 p-8 text-center">
              <p className="text-sm font-semibold text-[#07212B]">No support widgets deployed</p>
              <p className="mt-1 text-xs text-[#4A6B78]">
                Create a RAG knowledge base and deploy an embeddable widget in Knowledge Hub.
              </p>
              <Link
                href="/tools/rag-sandbox"
                className="mt-4 inline-flex rounded-xl bg-[#0C7C92] px-4 py-2 text-xs font-semibold text-white hover:bg-[#096477]"
              >
                Deploy widget
              </Link>
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {widgets.map((widget) => (
                <div
                  key={widget.id}
                  className="rounded-2xl border border-[#07212B]/10 bg-white/80 p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-[#07212B]">{widget.name}</h3>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        widget.active !== false
                          ? 'bg-emerald-50 text-emerald-800'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {widget.active !== false ? 'Active' : 'Paused'}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[#4A6B78]">
                    {widget.greeting || 'Hi! How can I help you today?'}
                  </p>
                  <p className="mt-2 text-[11px] text-[#4A6B78]">
                    Allowed origins:{' '}
                    {widget.allowedOrigins && widget.allowedOrigins.length > 0
                      ? widget.allowedOrigins.join(', ')
                      : 'Not restricted'}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'inbox' && (
        <div className="space-y-3">
          <div className="relative max-w-sm">
            <Search
              className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#4A6B78]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search inquiries or contacts…"
              className="w-full rounded-xl border border-[#07212B]/15 bg-white py-2 pl-8 pr-3 text-xs text-[#07212B] focus:border-[#0C7C92] focus:outline-none"
            />
          </div>

          {filteredUnanswered.length === 0 && filteredLeads.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#07212B]/20 bg-white/70 p-8 text-center text-xs text-[#4A6B78]">
              No unanswered widget chats or follow-up leads captured yet.
            </div>
          ) : (
            <div className="space-y-4">
              {filteredUnanswered.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-[#4A6B78]">
                    Low-confidence / unanswered widget questions ({filteredUnanswered.length})
                  </h3>
                  {filteredUnanswered.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-medium text-[#07212B]">{item.question}</span>
                        <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                          {item.verificationStatus ?? 'unverified'}
                        </span>
                      </div>
                      {item.createdAt && (
                        <p className="mt-1 text-[11px] text-[#4A6B78]">
                          {new Date(item.createdAt).toLocaleString()}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {filteredLeads.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-[#4A6B78]">
                    Follow-up leads ({filteredLeads.length})
                  </h3>
                  {filteredLeads.map((lead) => (
                    <div
                      key={lead.id}
                      className="rounded-2xl border border-[#07212B]/10 bg-white/80 p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-[#07212B]">
                          {lead.name || 'Visitor inquiry'}
                        </span>
                        <span className="text-[11px] text-[#4A6B78]">
                          {lead.email || lead.phone || 'No contact provided'}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-[#4A6B78]">
                        {lead.summary || 'Requested human follow-up'}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {tab === 'faqs' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-[#4A6B78]">
              Zero-token deterministic clustering of real customer follow-up requests into FAQ
              drafts.
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => void handleCopyFaq()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#07212B]/15 bg-white px-3 py-1.5 text-xs font-semibold text-[#07212B] hover:border-[#0C7C92]/40"
              >
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                {copied ? 'Copied!' : 'Copy Markdown'}
              </button>
              <button
                type="button"
                onClick={handleDownloadFaq}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0C7C92] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#096477]"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Export .md
              </button>
            </div>
          </div>

          {faqSuggestions.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#07212B]/20 bg-white/70 p-8 text-center text-xs text-[#4A6B78]">
              No FAQ gaps detected yet. As visitors request human follow-ups through your widget,
              Astras Support clusters repeating topics here automatically.
            </div>
          ) : (
            <div className="space-y-2.5">
              {faqSuggestions.map((faq) => (
                <div
                  key={faq.id}
                  className="rounded-2xl border border-[#07212B]/10 bg-white/80 p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-[#07212B]">{faq.topic}</h3>
                    <span className="rounded-full bg-[#EDF4F6] px-2 py-0.5 text-[10px] font-semibold text-[#07212B]">
                      {faq.occurrences} {faq.occurrences === 1 ? 'mention' : 'mentions'}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[#07212B]">
                    <span className="font-semibold">Inquiry:</span> {faq.sampleQuestion}
                  </p>
                  <p className="mt-1 text-xs text-[#4A6B78]">{faq.draftAnswer}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
