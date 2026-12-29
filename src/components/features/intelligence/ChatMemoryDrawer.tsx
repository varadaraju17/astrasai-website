'use client';

import React from 'react';
import { BookmarkPlus, Loader2, ShieldCheck, Trash2 } from 'lucide-react';
import { WorkspaceDrawer } from '@/components/ui/WorkspaceSurface';
import type { AgentMemoryRecord } from '@/lib/v4/foundation';

export function ChatMemoryDrawer({
  open,
  onClose,
  memoryDraft,
  memoryConsent,
  savingMemory,
  memories,
  onDraftChange,
  onConsentChange,
  onSaveMemory,
  onDeleteMemory,
}: {
  open: boolean;
  onClose: () => void;
  memoryDraft: string;
  memoryConsent: boolean;
  savingMemory: boolean;
  memories: AgentMemoryRecord[];
  onDraftChange: (value: string) => void;
  onConsentChange: (checked: boolean) => void;
  onSaveMemory: (e: React.FormEvent) => void;
  onDeleteMemory: (memoryId: string) => void;
}) {
  return (
    <WorkspaceDrawer open={open} title="Consented Memory" onClose={onClose}>
      <div className="space-y-5">
        <div className="rounded-xl border border-[#07212B]/10 bg-[#F7FAFB] p-3 text-xs leading-relaxed text-[#3A535E] dark:border-white/10 dark:bg-[#0D2A36] dark:text-[#A9C2CA]">
          <div className="mb-1 flex items-center gap-1.5 font-semibold text-[#07212B] dark:text-[#EDF6F8]">
            <ShieldCheck className="h-3.5 w-3.5 text-[#0C7C92]" />
            Explicit Consent Required
          </div>
          Facts are never stored automatically. Review and consent explicitly before saving.
        </div>

        <form onSubmit={onSaveMemory} className="space-y-3">
          <textarea
            rows={4}
            value={memoryDraft}
            onChange={(e) => onDraftChange(e.target.value)}
            placeholder="Fact to remember (4-500 chars)..."
            maxLength={500}
            aria-label="Memory fact to save"
            className="w-full rounded-xl border border-[#07212B]/15 bg-[#F7FAFB] px-3 py-2 text-xs text-[#07212B] focus:border-[#0C7C92] focus:outline-none focus:ring-2 focus:ring-[#0C7C92]/20 dark:border-white/15 dark:bg-[#0D2A36] dark:text-[#EDF6F8]"
          />
          <label className="flex items-start gap-2 text-xs text-[#3A535E] dark:text-[#A9C2CA]">
            <input
              type="checkbox"
              checked={memoryConsent}
              onChange={(e) => onConsentChange(e.target.checked)}
              className="mt-0.5 rounded border-[#07212B]/25"
            />
            <span>I consent to store this fact in durable memory.</span>
          </label>
          <button
            type="submit"
            disabled={savingMemory || !memoryConsent || memoryDraft.trim().length < 4}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#0C7C92] px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-[#09677A] disabled:opacity-50"
          >
            {savingMemory ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <BookmarkPlus className="h-3.5 w-3.5" />
            )}
            Save Memory
          </button>
        </form>

        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[#4B6470] dark:text-[#A9C2CA]">
            Saved Memories ({memories.length})
          </h3>
          {memories.length === 0 ? (
            <p className="mt-2 text-xs text-[#4B6470] dark:text-[#A9C2CA]">
              No durable memories saved in this scope.
            </p>
          ) : (
            <ul className="mt-2 space-y-2">
              {memories.map((mem) => (
                <li
                  key={mem.id}
                  className="flex items-start justify-between gap-2 rounded-xl border border-[#07212B]/10 bg-[#F7FAFB] px-3 py-2 text-xs text-[#2D4652] dark:border-white/10 dark:bg-[#0D2A36] dark:text-[#EDF6F8]"
                >
                  <span className="leading-snug">{mem.fact}</span>
                  <button
                    type="button"
                    onClick={() => onDeleteMemory(mem.id)}
                    aria-label="Delete memory"
                    className="shrink-0 text-[#4B6470] hover:text-rose-700 dark:text-[#A9C2CA] dark:hover:text-rose-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </WorkspaceDrawer>
  );
}
