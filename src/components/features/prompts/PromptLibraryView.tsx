'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Copy, Plus, Search, Trash2 } from 'lucide-react';
import { useAuth } from '@/components/features/auth/AuthContext';
import { useDebounce } from '@/lib/hooks/useDebounce';
import {
  interpolatePromptTemplate,
  PROMPT_CATEGORIES,
  STARTER_PROMPTS,
  type PromptCategory,
  type PromptTemplateRecord,
} from '@/lib/v51/promptLibrary';

export function PromptLibraryView() {
  const { profile, loading: authLoading } = useAuth();
  const [savedPrompts, setSavedPrompts] = useState<PromptTemplateRecord[]>([]);
  const [categoryFilter, setCategoryFilter] = useState<'all' | PromptCategory>('all');
  const [query, setQuery] = useState('');
  const debouncedQuery = useDebounce(query, 180);
  const [selectedId, setSelectedId] = useState<string>(STARTER_PROMPTS[0].id);
  const [vars, setVars] = useState<Record<string, string>>({});
  const [copied, setCopied] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<PromptCategory>('general');
  const [body, setBody] = useState('');
  const [error, setError] = useState<string | null>(null);

  const loadPrompts = useCallback(async () => {
    if (!profile) return;
    try {
      const res = await fetch('/api/prompts', { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as { prompts?: PromptTemplateRecord[] };
      setSavedPrompts(data.prompts ?? []);
    } catch {
      // Keep starter templates visible
    }
  }, [profile]);

  useEffect(() => {
    if (authLoading || !profile) return;
    let active = true;
    (async () => {
      try {
        const res = await fetch('/api/prompts', { cache: 'no-store' });
        if (!res.ok || !active) return;
        const data = (await res.json()) as { prompts?: PromptTemplateRecord[] };
        if (active) setSavedPrompts(data.prompts ?? []);
      } catch {
        // Keep starter templates visible
      }
    })();
    return () => {
      active = false;
    };
  }, [authLoading, profile]);

  const allPrompts = useMemo(() => {
    const starters = STARTER_PROMPTS.map((s) => ({
      ...s,
      workspaceId: null,
      ownerUid: 'system',
      createdAt: '',
      updatedAt: '',
      isStarter: true,
    }));
    const mine = savedPrompts.map((p) => ({ ...p, isStarter: false }));
    return [...mine, ...starters];
  }, [savedPrompts]);

  const filtered = useMemo(() => {
    const q = debouncedQuery.trim().toLowerCase();
    return allPrompts.filter((p) => {
      if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.body.toLowerCase().includes(q)
      );
    });
  }, [allPrompts, categoryFilter, debouncedQuery]);

  const activePrompt = allPrompts.find((p) => p.id === selectedId) ?? filtered[0] ?? null;
  const renderedPrompt = activePrompt ? interpolatePromptTemplate(activePrompt.body, vars) : '';

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setError(null);
    try {
      const res = await fetch('/api/prompts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, category, body, visibility: 'workspace' }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? 'Could not save prompt.');
      setTitle('');
      setBody('');
      setShowCreate(false);
      await loadPrompts();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save prompt.');
    }
  };

  const handleDelete = async (id: string) => {
    // Optimistic UI removal with automatic rollback if server delete fails
    const previous = savedPrompts;
    setError(null);
    setSavedPrompts((prev) => prev.filter((p) => p.id !== id));
    try {
      const res = await fetch(`/api/prompts?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
      if (!res.ok) {
        setSavedPrompts(previous);
        setError('Could not delete prompt. Restored it to your library.');
      }
    } catch {
      setSavedPrompts(previous);
      setError('Network error while deleting prompt. Restored it to your library.');
    }
  };

  const handleCopy = async () => {
    if (!renderedPrompt) return;
    await navigator.clipboard.writeText(renderedPrompt);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 rounded-2xl border border-[#07212B]/10 bg-white/80 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[#4A6B78]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search prompts…"
              className="w-48 rounded-xl border border-[#07212B]/15 bg-white py-1.5 pl-8 pr-3 text-xs text-[#07212B] focus:border-[#0C7C92] focus:outline-none"
            />
          </div>
          <select
            aria-label="Filter prompt category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as 'all' | PromptCategory)}
            className="rounded-xl border border-[#07212B]/15 bg-white px-3 py-1.5 text-xs text-[#07212B]"
          >
            <option value="all">All categories</option>
            {PROMPT_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          disabled={!profile}
          onClick={() => setShowCreate((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#0C7C92] px-4 py-2 text-xs font-semibold text-white hover:bg-[#096477] disabled:opacity-60"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          New prompt
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs text-rose-800">
          {error}
        </div>
      )}

      {showCreate && (
        <form
          onSubmit={handleCreate}
          className="space-y-3 rounded-2xl border border-[#0C7C92]/30 bg-white/90 p-4"
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Prompt title"
              className="rounded-xl border border-[#07212B]/15 px-3 py-2 text-xs text-[#07212B]"
            />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as PromptCategory)}
              className="rounded-xl border border-[#07212B]/15 px-3 py-2 text-xs text-[#07212B]"
            >
              {PROMPT_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <textarea
            required
            rows={3}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Write your prompt template using {{variables}}…"
            className="w-full rounded-xl border border-[#07212B]/15 px-3 py-2 text-xs text-[#07212B]"
          />
          <button
            type="submit"
            className="rounded-xl bg-[#0C7C92] px-4 py-1.5 text-xs font-semibold text-white"
          >
            Save prompt
          </button>
        </form>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-2.5">
          {filtered.map((p) => (
            <div
              key={p.id}
              className={`rounded-2xl border p-4 transition ${
                activePrompt?.id === p.id
                  ? 'border-[#0C7C92] bg-[#EDF4F6]'
                  : 'border-[#07212B]/10 bg-white/80 hover:border-[#0C7C92]/40'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedId(p.id);
                    setVars({});
                  }}
                  className="text-left"
                >
                  <span className="text-sm font-semibold text-[#07212B]">{p.title}</span>
                  <span className="ml-2 rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold uppercase text-[#0C7C92]">
                    {p.category}
                  </span>
                  {p.description && <p className="mt-1 text-xs text-[#4A6B78]">{p.description}</p>}
                </button>
                {!p.isStarter && (
                  <button
                    type="button"
                    aria-label={`Delete ${p.title}`}
                    onClick={() => void handleDelete(p.id)}
                    className="rounded-lg p-1 text-[#4A6B78] hover:text-rose-700"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        <div className="rounded-2xl border border-[#07212B]/10 bg-white/80 p-5">
          <h2 className="text-sm font-semibold text-[#07212B]">Live template preview</h2>
          {activePrompt ? (
            <div className="mt-3 space-y-3">
              {activePrompt.variables.length > 0 && (
                <div className="grid gap-2 sm:grid-cols-2">
                  {activePrompt.variables.map((v) => (
                    <input
                      key={v}
                      value={vars[v] ?? ''}
                      onChange={(e) => setVars((prev) => ({ ...prev, [v]: e.target.value }))}
                      placeholder={v}
                      className="rounded-xl border border-[#07212B]/15 px-3 py-1.5 text-xs text-[#07212B]"
                    />
                  ))}
                </div>
              )}
              <pre className="whitespace-pre-wrap rounded-xl bg-[#EDF4F6] p-3 text-xs text-[#07212B]">
                {renderedPrompt}
              </pre>
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0C7C92] px-4 py-2 text-xs font-semibold text-white"
              >
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                {copied ? 'Copied!' : 'Copy rendered prompt'}
              </button>
            </div>
          ) : (
            <p className="mt-2 text-xs text-[#4A6B78]">Select a prompt to fill variables.</p>
          )}
        </div>
      </div>
    </div>
  );
}
