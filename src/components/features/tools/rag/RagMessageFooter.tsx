'use client';

import React from 'react';
import { Check, FileText, ShieldCheck } from 'lucide-react';
import type { CitationVerificationResult } from '@/lib/agent/rag/citationVerifier';
import type { RankedRagChunk } from '@/lib/agent/skills/ragEngine';

interface RagMessageFooterProps {
  verification?: CitationVerificationResult;
  sources?: RankedRagChunk[];
  canSaveToEval: boolean;
  savedToEval: boolean;
  onInspectSources: () => void;
  onSaveToEval: () => void;
}

export default function RagMessageFooter({
  verification,
  sources,
  canSaveToEval,
  savedToEval,
  onInspectSources,
  onSaveToEval,
}: RagMessageFooterProps) {
  if (!verification && !(sources && sources.length > 0) && !canSaveToEval) {
    return null;
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      {verification && (
        <span
          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[10px] font-medium ${
            verification.status === 'verified'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:text-emerald-200'
              : verification.status === 'partial'
                ? 'border-cyan-200 bg-cyan-50 text-cyan-800 dark:border-[#22D3EE]/30 dark:bg-[#22D3EE]/15 dark:text-[#67E8F9]'
                : 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-400/30 dark:bg-amber-500/15 dark:text-amber-200'
          }`}
        >
          <ShieldCheck className="w-3 h-3" />
          {verification.status === 'verified'
            ? `Verified (${verification.faithfulnessScore}%)`
            : verification.status === 'partial'
              ? `Partial (${verification.faithfulnessScore}%)`
              : `Review (${verification.faithfulnessScore}%)`}
        </span>
      )}
      {sources && sources.length > 0 && (
        <button
          type="button"
          onClick={onInspectSources}
          className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#475569] hover:text-cyan-800 dark:text-[#9CBCC7] dark:hover:text-[#67E8F9] transition-colors"
        >
          <FileText className="w-3 h-3 text-cyan-700 dark:text-[#22D3EE]" />
          Inspect {sources.length} source{sources.length === 1 ? '' : 's'}
        </button>
      )}
      {canSaveToEval && (
        <button
          type="button"
          onClick={onSaveToEval}
          className="inline-flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded-full border border-slate-200 bg-slate-50 text-[#475569] hover:border-cyan-300 hover:text-cyan-800 dark:border-white/10 dark:bg-[#0F2D3A] dark:text-[#9CBCC7] dark:hover:border-[#22D3EE]/40 dark:hover:text-[#67E8F9] transition-colors"
        >
          {savedToEval ? (
            <>
              <Check className="w-3 h-3 text-emerald-500" />
              Saved to Eval
            </>
          ) : (
            'Save to Eval'
          )}
        </button>
      )}
    </div>
  );
}
