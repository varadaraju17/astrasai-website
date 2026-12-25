'use client';

import React, { useMemo } from 'react';
import { FileText, X } from 'lucide-react';
import { buildHighlightSegments } from '@/lib/agent/rag/citationHighlight';
import type { RankedRagChunk } from '@/lib/agent/skills/ragEngine';

interface RagCitationDrawerProps {
  open: boolean;
  query: string;
  sources: RankedRagChunk[];
  selectedSourceId: number | null;
  onSelectSource: (id: number) => void;
  onClose: () => void;
}

export default function RagCitationDrawer({
  open,
  query,
  sources,
  selectedSourceId,
  onSelectSource,
  onClose,
}: RagCitationDrawerProps) {
  const activeChunk = useMemo(
    () => sources.find((s) => s.id === selectedSourceId) ?? sources[0] ?? null,
    [sources, selectedSourceId]
  );

  const segments = useMemo(
    () =>
      activeChunk
        ? buildHighlightSegments(activeChunk.text, query, activeChunk.matchedTerms)
        : [],
    [activeChunk, query]
  );

  if (!open || !activeChunk) return null;

  return (
    <div
      role="dialog"
      aria-label="Citation Inspector"
      className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md h-full bg-[#F8FAFC] border-l border-slate-900/[0.1] flex flex-col shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-900/[0.08]">
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-cyan-700">
              Citation Inspector
            </p>
            <h3 className="text-sm font-bold text-[#0F172A] truncate mt-0.5">
              {activeChunk.heading || activeChunk.label}
            </h3>
          </div>
          <button
            type="button"
            aria-label="Close citation inspector"
            onClick={onClose}
            className="p-2 rounded-xl border border-slate-900/[0.1] bg-[#F3F5FA] text-[#475569] hover:text-[#0F172A] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Source tabs */}
        <div className="flex gap-1.5 px-5 py-3 overflow-x-auto border-b border-slate-900/[0.08]">
          {sources.map((src) => (
            <button
              key={src.id}
              type="button"
              onClick={() => onSelectSource(src.id)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-mono shrink-0 border transition-colors ${
                src.id === activeChunk.id
                  ? 'border-cyan-400/50 bg-cyan-500/15 text-cyan-700 font-semibold'
                  : 'border-slate-900/[0.08] bg-[#F3F5FA] text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              Source #{src.id} · {src.score}%
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          <div className="p-3 rounded-xl border border-slate-900/[0.08] bg-[#F3F5FA] space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="inline-flex items-center gap-1.5 font-medium text-[#334155]">
                <FileText className="w-3.5 h-3.5 text-cyan-700" />
                {activeChunk.label}
              </span>
              <span className="font-mono text-emerald-700 font-semibold">
                {activeChunk.score}% relevance
              </span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-slate-900/[0.05] overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-emerald-400"
                style={{ width: `${Math.max(12, activeChunk.score)}%` }}
              />
            </div>
          </div>

          {query && (
            <p className="text-[11px] text-[#475569]">
              Matched against:{' '}
              <span className="text-[#334155] font-medium">&ldquo;{query}&rdquo;</span>
            </p>
          )}

          <div className="p-4 rounded-2xl border border-slate-900/[0.1] bg-[#F8FAFC] text-xs sm:text-[13px] text-[#334155] leading-relaxed whitespace-pre-wrap break-words font-mono">
            {segments.map((seg, idx) =>
              seg.matched ? (
                <mark
                  key={idx}
                  className="bg-cyan-400/25 text-cyan-700 rounded px-0.5 font-semibold"
                >
                  {seg.text}
                </mark>
              ) : (
                <React.Fragment key={idx}>{seg.text}</React.Fragment>
              )
            )}
          </div>

          {activeChunk.matchedTerms.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[#475569]">
                Retrieval Signals
              </p>
              <div className="flex flex-wrap gap-1.5">
                {activeChunk.matchedTerms.map((term) => (
                  <span
                    key={term}
                    className="px-2 py-0.5 rounded-md border border-slate-900/[0.1] bg-[#F3F5FA] text-[10px] font-mono text-cyan-700"
                  >
                    {term}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
