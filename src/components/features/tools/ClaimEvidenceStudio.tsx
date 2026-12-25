'use client';

import React, { useState } from 'react';
import { ExternalLink, FileSearch, ShieldAlert } from 'lucide-react';
import { buildClaimEvidenceKit } from '@/lib/agent/skills/claimEvidence';
import type { ClaimEvidenceResult } from '@/lib/agent/types';

export default function ClaimEvidenceStudio() {
  const [text, setText] = useState('');
  const [sourceLabel, setSourceLabel] = useState('');
  const [result, setResult] = useState<ClaimEvidenceResult | null>(null);

  const handleAnalyze = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    setResult(buildClaimEvidenceKit(text, sourceLabel.trim() || 'Pasted text / transcript'));
  };

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleAnalyze}
        className="rounded-[26px] border border-white/[0.1] bg-[#0B101C] p-6 sm:p-8 space-y-5 shadow-[0_24px_80px_rgba(0,0,0,0.45)]"
      >
        <div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-amber-300 mb-1.5">
            <FileSearch className="w-3.5 h-3.5" />
            Source Verification
          </span>
          <h2 className="text-2xl font-bold text-[#F5F7FB]">Claim Evidence Kit</h2>
          <p className="text-sm text-[#94A3B8] mt-1">
            Paste any article excerpt, social post, or transcript to isolate verbatim checkable
            statements, framing signals, and direct verification links right in your browser.
          </p>
        </div>

        <input
          type="text"
          maxLength={100}
          placeholder="Optional source label (e.g., Earnings transcript, News excerpt)"
          value={sourceLabel}
          onChange={(e) => setSourceLabel(e.target.value)}
          className="w-full px-3.5 py-2.5 rounded-xl bg-[#05070E] border border-white/[0.12] text-sm text-[#F5F7FB] placeholder-[#94A3B8]/60 focus:outline-none focus:border-[#3B82F6]"
        />

        <textarea
          rows={7}
          required
          placeholder="Paste statements, quotes, or a transcript here..."
          value={text}
          onChange={(e) => setText(e.target.value)}
          className="w-full px-3.5 py-3 rounded-xl bg-[#05070E] border border-white/[0.12] text-sm text-[#F5F7FB] placeholder-[#94A3B8]/60 focus:outline-none focus:border-[#3B82F6]"
        />

        <button
          type="submit"
          className="aurora-btn px-6 py-3 rounded-xl text-sm font-semibold inline-flex items-center gap-2"
        >
          <FileSearch className="w-4 h-4" />
          Extract Evidence Links
        </button>
      </form>

      {result && (
        <div className="space-y-4">
          <div className="p-4 rounded-2xl border border-amber-500/30 bg-amber-500/10 text-amber-200 text-xs flex items-start gap-2.5">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{result.disclaimer}</span>
          </div>

          {result.claims.length === 0 ? (
            <div className="rounded-2xl border border-white/[0.08] bg-[#0B101C] p-6 text-sm text-[#94A3B8]">
              No full sentences (18–500 chars) were detected. Paste a longer excerpt or transcript.
            </div>
          ) : (
            <div className="space-y-3">
              {result.claims.map((claim, idx) => (
                <article
                  key={`${idx}-${claim.category}`}
                  className="rounded-2xl border border-white/[0.08] bg-[#0B101C] p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-[0.08em] border border-cyan-400/30 bg-cyan-500/10 text-cyan-300">
                      {claim.category.replace('_', ' ')}
                    </span>
                    <span className="text-[11px] font-mono text-[#94A3B8]">
                      Claim #{idx + 1}
                    </span>
                  </div>
                  <blockquote className="border-l-2 border-cyan-400/50 pl-3 text-sm text-[#F5F7FB] leading-relaxed">
                    &ldquo;{claim.quote}&rdquo;
                  </blockquote>
                  <ul className="space-y-1 text-xs text-[#CBD5E1]">
                    {claim.signals.map((sig, sIdx) => (
                      <li key={sIdx}>• {sig}</li>
                    ))}
                  </ul>
                  <div className="flex flex-wrap gap-2 pt-1">
                    {claim.verificationLinks.map((lnk) => (
                      <a
                        key={lnk.label}
                        href={lnk.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1.5 rounded-lg border border-white/[0.12] bg-[#05070E] text-[11px] font-medium text-[#93C5FD] hover:border-cyan-400/50 hover:text-white inline-flex items-center gap-1"
                      >
                        {lnk.label}
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    ))}
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
