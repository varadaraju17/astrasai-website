'use client';

import { useMemo, useState } from 'react';
import { AlertTriangle, Download, Plus, Trash2 } from 'lucide-react';
import {
  buildCitedResearchReport,
  buildResearchPlan,
  detectSourceConflicts,
  type ResearchSource,
} from '@/lib/v51/deepResearch';

const INITIAL_SOURCES: ResearchSource[] = [
  {
    id: 'src-1',
    title: 'Internal Policy Draft',
    publishedDate: '2026-11-15',
    excerpt: 'Enterprise refunds are available within 14 days for annual subscriptions.',
  },
  {
    id: 'src-2',
    title: 'Legacy FAQ Page',
    publishedDate: '2026-06-01',
    excerpt: 'Enterprise refunds are not available for annual subscriptions after activation.',
  },
];

export function DeepResearchView() {
  const [question, setQuestion] = useState('What is our annual subscription refund policy?');
  const [sources, setSources] = useState<ResearchSource[]>(INITIAL_SOURCES);
  const [newTitle, setNewTitle] = useState('');
  const [newDate, setNewDate] = useState('');
  const [newExcerpt, setNewExcerpt] = useState('');

  const plan = useMemo(() => buildResearchPlan(question), [question]);
  const conflicts = useMemo(() => detectSourceConflicts(sources), [sources]);
  const report = useMemo(
    () => buildCitedResearchReport({ question, plan, sources, conflicts }),
    [question, plan, sources, conflicts]
  );

  const handleAddSource = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newExcerpt.trim()) return;
    setSources((prev) => [
      ...prev,
      {
        id: `src-${Date.now()}`,
        title: newTitle.trim(),
        publishedDate: newDate.trim() || undefined,
        excerpt: newExcerpt.trim(),
      },
    ]);
    setNewTitle('');
    setNewDate('');
    setNewExcerpt('');
  };

  const handleDownload = () => {
    const blob = new Blob([report], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'deep-research-report.md';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-[#07212B]/10 bg-white/80 p-5">
        <label className="text-xs font-semibold text-[#07212B]" htmlFor="research-q">
          Research question (0 paid search APIs — uses attached sources)
        </label>
        <input
          id="research-q"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          className="mt-2 w-full rounded-xl border border-[#07212B]/15 px-3 py-2 text-sm text-[#07212B]"
        />
        <ol className="mt-3 list-decimal space-y-1 pl-5 text-xs text-[#4A6B78]">
          {plan.map((step, i) => (
            <li key={i}>{step}</li>
          ))}
        </ol>
      </div>

      {conflicts.length > 0 && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="h-4 w-4" aria-hidden="true" />
            {conflicts.length} potential source contradiction{conflicts.length === 1 ? '' : 's'}{' '}
            detected
          </div>
          <ul className="mt-2 space-y-1.5">
            {conflicts.map((c, i) => (
              <li key={i}>
                <strong>{c.topic}</strong>: <em>{c.sourceA.title}</em> vs <em>{c.sourceB.title}</em>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-3">
          {sources.map((src) => (
            <div key={src.id} className="rounded-2xl border border-[#07212B]/10 bg-white/80 p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-[#07212B]">{src.title}</h3>
                  {src.publishedDate && (
                    <p className="text-[11px] text-[#4A6B78]">Published: {src.publishedDate}</p>
                  )}
                </div>
                <button
                  type="button"
                  aria-label={`Remove ${src.title}`}
                  onClick={() => setSources((prev) => prev.filter((s) => s.id !== src.id))}
                  className="p-1 text-[#4A6B78] hover:text-rose-700"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
              <p className="mt-2 text-xs text-[#07212B]">{src.excerpt}</p>
            </div>
          ))}

          <form
            onSubmit={handleAddSource}
            className="space-y-2 rounded-2xl border border-[#0C7C92]/30 bg-white/90 p-4"
          >
            <div className="grid gap-2 sm:grid-cols-2">
              <input
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Source title"
                className="rounded-xl border border-[#07212B]/15 px-3 py-1.5 text-xs text-[#07212B]"
              />
              <input
                type="date"
                value={newDate}
                onChange={(e) => setNewDate(e.target.value)}
                className="rounded-xl border border-[#07212B]/15 px-3 py-1.5 text-xs text-[#07212B]"
              />
            </div>
            <textarea
              required
              rows={2}
              value={newExcerpt}
              onChange={(e) => setNewExcerpt(e.target.value)}
              placeholder="Paste verified excerpt…"
              className="w-full rounded-xl border border-[#07212B]/15 px-3 py-1.5 text-xs text-[#07212B]"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-xl bg-[#0C7C92] px-3 py-1.5 text-xs font-semibold text-white"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Add source
            </button>
          </form>
        </div>

        <div className="rounded-2xl border border-[#07212B]/10 bg-white/80 p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[#07212B]">Cited report preview</h2>
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0C7C92] px-3 py-1.5 text-xs font-semibold text-white"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Export .md
            </button>
          </div>
          <pre className="mt-3 max-h-[420px] overflow-auto whitespace-pre-wrap rounded-xl bg-[#EDF4F6] p-3 text-xs text-[#07212B]">
            {report}
          </pre>
        </div>
      </div>
    </div>
  );
}
