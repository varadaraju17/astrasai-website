'use client';

import React, { useEffect, useMemo } from 'react';
import { FileText, X } from 'lucide-react';
import { buildHighlightSegments } from '@/lib/agent/rag/citationHighlight';
import { verifyAnswerClaimLevel } from '@/lib/agent/rag/citationVerifier';
import type { RankedRagChunk } from '@/lib/agent/skills/ragEngine';

interface RagCitationDrawerProps {
  open: boolean;
  query: string;
  answer?: string;
  sources: RankedRagChunk[];
  selectedSourceId: number | null;
  onSelectSource: (id: number) => void;
  onClose: () => void;
}

export default function RagCitationDrawer({
  open,
  query,
  answer,
  sources,
  selectedSourceId,
  onSelectSource,
  onClose,
}: RagCitationDrawerProps) {
  const activeChunk = useMemo(
    () => sources.find((s) => s.id === selectedSourceId) ?? sources[0] ?? null,
    [sources, selectedSourceId]
  );

  const claimReport = useMemo(
    () =>
      answer && sources.length > 0
        ? verifyAnswerClaimLevel(
            answer,
            sources.map((s) => ({ id: s.id, text: s.text }))
          )
        : null,
    [answer, sources]
  );

  const segments = useMemo(
    () =>
      activeChunk ? buildHighlightSegments(activeChunk.text, query, activeChunk.matchedTerms) : [],
    [activeChunk, query]
  );

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open || !activeChunk) return null;

  return (
    <div
      role="dialog"
      aria-label="Citation Inspector"
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/45 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md h-full bg-white border-l border-slate-200 dark:bg-[#0B232E] dark:border-white/10 flex flex-col shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-200 dark:border-white/10">
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-cyan-700 dark:text-[#67E8F9]">
              Citation Inspector
            </p>
            <h3 className="text-sm font-bold text-[#0F172A] dark:text-[#ECF6F9] truncate mt-0.5">
              {activeChunk.heading || activeChunk.label}
            </h3>
          </div>
          <button
            type="button"
            aria-label="Close citation inspector"
            onClick={onClose}
            className="p-2 rounded-xl border border-slate-200 bg-slate-50 text-[#4F6E79] hover:text-[#07212B] dark:border-white/10 dark:bg-[#102F3D] dark:text-[#9CBCC7] dark:hover:text-[#ECF6F9] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Source tabs */}
        <div className="flex gap-1.5 px-5 py-3 overflow-x-auto border-b border-slate-200">
          {sources.map((src) => (
            <button
              key={src.id}
              type="button"
              onClick={() => onSelectSource(src.id)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-mono shrink-0 border transition-colors ${
                src.id === activeChunk.id
                  ? 'border-cyan-400/50 bg-cyan-50 text-cyan-800 font-semibold'
                  : 'border-slate-200 bg-slate-50 text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              Source #{src.id} · {src.score}%
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          <div className="p-3 rounded-xl border border-slate-200 bg-slate-50 space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="inline-flex items-center gap-1.5 font-medium text-[#334155]">
                <FileText className="w-3.5 h-3.5 text-cyan-700" />
                {activeChunk.label}
              </span>
              <span className="font-mono text-emerald-700 font-semibold">
                {activeChunk.score}% relevance
              </span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-emerald-400"
                style={{ width: `${Math.max(12, activeChunk.score)}%` }}
              />
            </div>
          </div>

          {query && (
            <p className="text-[11px] text-[#475569]">
              Matched against:{' '}
              <span className="text-[#1E293B] font-medium">&ldquo;{query}&rdquo;</span>
            </p>
          )}

          <div className="p-4 rounded-xl border border-[#07212B]/10 bg-[#EFF5F7]/70 text-xs sm:text-[13px] text-[#31525E] leading-relaxed whitespace-pre-wrap break-words font-mono">
            {segments.map((seg, idx) =>
              seg.matched ? (
                <mark
                  key={idx}
                  className="bg-cyan-100 text-cyan-900 dark:bg-[#22D3EE]/25 dark:text-[#ECF6F9] rounded px-0.5 font-semibold"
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
              <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[#475569] dark:text-[#9CBCC7]">
                Retrieval Signals
              </p>
              <div className="flex flex-wrap gap-1.5">
                {activeChunk.matchedTerms.map((term) => (
                  <span
                    key={term}
                    className="px-2 py-0.5 rounded-md border border-[#07212B]/10 bg-[#EFF5F7]/70 dark:border-white/10 dark:bg-[#0F2D3A] text-[10px] font-mono text-[#31525E] dark:text-[#CBE0E7]"
                  >
                    {term}
                  </span>
                ))}
              </div>
            </div>
          )}

          {claimReport && claimReport.totalClaims > 0 && (
            <div className="space-y-2 pt-3 border-t border-slate-200 dark:border-white/10">
              <div className="flex items-center justify-between">
                <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-cyan-700 dark:text-[#67E8F9]">
                  Claim-Level Citation Audit
                </p>
                <span className="text-[10px] font-mono text-[#475569] dark:text-[#9CBCC7]">
                  {claimReport.supportedClaims}/{claimReport.totalClaims} supported
                </span>
              </div>
              <div className="space-y-1.5">
                {claimReport.claims.slice(0, 6).map((c, idx) => (
                  <div
                    key={idx}
                    className="p-2.5 rounded-xl border border-slate-200 bg-slate-50 dark:border-white/10 dark:bg-[#0F2D3A] space-y-1 text-[11px]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`font-mono text-[10px] font-semibold uppercase ${
                          c.status === 'supported'
                            ? 'text-emerald-700 dark:text-emerald-300'
                            : c.status === 'weak'
                              ? 'text-cyan-700 dark:text-[#67E8F9]'
                              : c.status === 'unsupported'
                                ? 'text-rose-700 dark:text-rose-300'
                                : 'text-slate-500 dark:text-[#9CBCC7]'
                        }`}
                      >
                        {c.status}
                      </span>
                      {c.citedSourceIds.length > 0 && (
                        <span className="font-mono text-[10px] text-[#475569] dark:text-[#9CBCC7]">
                          #{c.citedSourceIds.join(', #')}
                        </span>
                      )}
                    </div>
                    <p className="text-[#1E293B] dark:text-[#ECF6F9] line-clamp-2">{c.claim}</p>
                    {c.reasons.length > 0 && (
                      <p className="text-[10px] text-amber-800 dark:text-amber-300">
                        {c.reasons[0]}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
