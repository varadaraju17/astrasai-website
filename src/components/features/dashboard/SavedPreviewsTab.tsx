'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Download, Eye, Search, Trash2 } from 'lucide-react';
import type { SavedPreviewSummary } from '@/types';
import WorkspaceError from '@/components/ui/WorkspaceError';

interface SavedPreviewsTabProps {
  previews: SavedPreviewSummary[];
  loading: boolean;
  error: string;
  onRetry: () => void;
  onOpenPreview: (p: SavedPreviewSummary) => Promise<void>;
  onDownloadPreview: (p: SavedPreviewSummary) => Promise<void>;
  onDeletePreview: (id: string) => Promise<boolean>;
}

export default function SavedPreviewsTab({
  previews,
  loading,
  error,
  onRetry,
  onOpenPreview,
  onDownloadPreview,
  onDeletePreview,
}: SavedPreviewsTabProps) {
  const [search, setSearch] = useState('');
  const [themeFilter, setThemeFilter] = useState<'all' | 'light' | 'dark'>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return previews.filter((p) => {
      const matchTheme = themeFilter === 'all' || p.theme === themeFilter;
      const matchQuery =
        !q || p.businessName.toLowerCase().includes(q) || p.industry.toLowerCase().includes(q);
      return matchTheme && matchQuery;
    });
  }, [previews, search, themeFilter]);

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    try {
      if (await onDeletePreview(id)) setConfirmDeleteId(null);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="rounded-[26px] border border-white/[0.08] bg-[#0B101C] p-6 sm:p-7 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold text-[#F5F7FB]">Saved Previews</h2>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Search previews"
              placeholder="Search previews..."
              className="pl-8 pr-3 py-1.5 rounded-xl bg-[#05070E] border border-white/[0.1] text-xs text-[#F5F7FB] placeholder:text-[#94A3B8]/60 focus:outline-none focus:border-[#60A5FA]"
            />
          </div>
          {(['all', 'light', 'dark'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setThemeFilter(mode)}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium capitalize border transition-colors ${
                themeFilter === mode
                  ? 'bg-gradient-to-r from-blue-600 via-indigo-500 to-violet-500 text-white border-indigo-400/60'
                  : 'bg-[#05070E] text-[#94A3B8] border-white/[0.1] hover:text-white'
              }`}
            >
              {mode}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div role="status" className="py-12 text-center text-sm text-[#94A3B8]">
          Loading saved previews...
        </div>
      ) : error ? (
        <WorkspaceError message={error} onRetry={onRetry} />
      ) : filtered.length === 0 ? (
        <div className="py-12 text-center space-y-3 border border-dashed border-white/[0.1] rounded-2xl">
          <p className="text-sm text-[#94A3B8]">
            {previews.length === 0
              ? 'You have not saved any previews yet.'
              : 'No previews match your current filter.'}
          </p>
          <Link
            href="/demo-preview"
            className="aurora-btn inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold"
          >
            Create a Preview
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((p) => (
            <div
              key={p.id}
              className="rounded-2xl border border-white/[0.08] hover:border-[#60A5FA]/35 bg-[#05070E] p-5 space-y-4 transition-colors"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-3.5 h-3.5 rounded-full shrink-0 border border-white/25"
                      style={{
                        background: `linear-gradient(135deg, ${p.primaryColor}, ${p.accentColor})`,
                      }}
                    />
                    <h3 className="text-sm font-semibold text-[#F5F7FB] truncate">
                      {p.businessName}
                    </h3>
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-mono uppercase bg-white/[0.06] text-[#CBD5E1]">
                    {p.theme}
                  </span>
                </div>
                <p className="text-xs text-[#94A3B8] truncate">{p.industry}</p>
                <p className="text-[11px] text-[#94A3B8]">
                  {new Date(p.createdAt).toLocaleDateString('en-IN', {
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                  })}
                </p>
              </div>

              {confirmDeleteId === p.id ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={deletingId === p.id}
                    onClick={() => void handleDelete(p.id)}
                    className="flex-1 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold"
                  >
                    {deletingId === p.id ? 'Deleting...' : 'Confirm'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(null)}
                    className="px-3 py-1.5 rounded-lg border border-white/[0.12] text-xs text-[#CBD5E1]"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void onOpenPreview(p)}
                    className="flex-1 px-3 py-2 rounded-lg bg-[#3B82F6]/15 border border-[#60A5FA]/30 hover:bg-[#3B82F6]/25 text-xs font-semibold text-[#93C5FD] inline-flex items-center justify-center gap-1"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Preview
                  </button>
                  <button
                    type="button"
                    aria-label={`Download ${p.businessName}`}
                    onClick={() => void onDownloadPreview(p)}
                    className="px-3 py-2 rounded-lg border border-white/[0.12] hover:border-[#60A5FA]/50 text-xs text-[#CBD5E1] hover:text-white"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${p.businessName}`}
                    onClick={() => setConfirmDeleteId(p.id)}
                    className="px-3 py-2 rounded-lg border border-rose-500/25 hover:bg-rose-500/15 text-xs text-rose-300"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
