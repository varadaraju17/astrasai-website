'use client';

import React from 'react';
import { Send, Square } from 'lucide-react';
import type { ChatMode } from '@/components/features/workspace/UnifiedChatView';

export function ChatComposer({
  input,
  mode,
  isGenerating,
  loadingHistory,
  creatingProject,
  onInputChange,
  onSubmit,
  onStop,
}: {
  input: string;
  mode: ChatMode;
  isGenerating: boolean;
  loadingHistory: boolean;
  creatingProject: boolean;
  onInputChange: (value: string) => void;
  onSubmit: (value: string) => void;
  onStop: () => void;
}) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(input);
      }}
      className="border-t border-[#07212B]/10 bg-white/70 p-3 backdrop-blur sm:p-4 dark:border-white/10 dark:bg-[#0B222C]/70"
    >
      <div className="mx-auto flex max-w-3xl items-end gap-2">
        <textarea
          rows={2}
          value={input}
          onChange={(e) => onInputChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              onSubmit(input);
            }
          }}
          placeholder={
            mode === 'brain'
              ? 'Describe a goal for Astras Brain (e.g. Audit SEO for https://astrasai.in)...'
              : 'Ask anything on free-tier models...'
          }
          aria-label="Message prompt"
          className="min-h-[52px] min-w-0 flex-1 resize-none rounded-xl border border-[#07212B]/15 bg-[#F7FAFB] px-3.5 py-2.5 text-sm text-[#07212B] placeholder:text-[#4B6470]/75 focus:border-[#0C7C92] focus:outline-none focus:ring-2 focus:ring-[#0C7C92]/20 dark:border-white/15 dark:bg-[#0D2A36] dark:text-[#EDF6F8] dark:placeholder:text-[#A9C2CA]/70"
        />

        {isGenerating ? (
          <button
            type="button"
            onClick={onStop}
            className="inline-flex h-[46px] shrink-0 items-center gap-1.5 rounded-xl bg-rose-700 px-4 text-xs font-semibold text-white transition-colors hover:bg-rose-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
          >
            <Square className="h-3.5 w-3.5 fill-current" />
            Stop
          </button>
        ) : (
          <button
            type="submit"
            disabled={!input.trim() || loadingHistory || creatingProject}
            className="inline-flex h-[46px] shrink-0 items-center gap-1.5 rounded-xl bg-[#07212B] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#0C7C92] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0C7C92] disabled:opacity-40"
          >
            <Send className="h-3.5 w-3.5" />
            Send
          </button>
        )}
      </div>
    </form>
  );
}
