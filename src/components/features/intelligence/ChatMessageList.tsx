'use client';

import React, { useState } from 'react';
import { BookmarkPlus, Check, Copy, Pencil, RotateCcw, Send, X } from 'lucide-react';
import A2UiArtifactCard from '@/components/features/chat/A2UiArtifactCard';
import type { ChatMode, UnifiedChatMessage } from '@/components/features/workspace/UnifiedChatView';
import { extractA2UiSegments } from '@/lib/ai/a2uiParser';

export function ChatMessageList({
  messages,
  mode,
  copiedId,
  isGenerating,
  searchQuery = '',
  streamEndRef,
  onCopy,
  onRetry,
  onEditAndResend,
  onDraftMemory,
}: {
  messages: UnifiedChatMessage[];
  mode: ChatMode;
  copiedId: string | null;
  isGenerating: boolean;
  searchQuery?: string;
  streamEndRef: React.RefObject<HTMLDivElement | null>;
  onCopy: (id: string, content: string) => void;
  onRetry: (index: number) => void;
  onEditAndResend?: (index: number, newContent: string) => void;
  onDraftMemory: (content: string) => void;
}) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const indexedMessages = messages
    .map((msg, idx) => ({ msg, idx }))
    .filter(({ msg }) =>
      normalizedQuery ? msg.content.toLowerCase().includes(normalizedQuery) : true
    );

  function startEdit(msg: UnifiedChatMessage) {
    setEditingId(msg.id);
    setEditDraft(msg.content);
  }

  function cancelEdit() {
    setEditingId(null);
    setEditDraft('');
  }

  function submitEdit(idx: number) {
    const trimmed = editDraft.trim();
    if (!trimmed || !onEditAndResend) return;
    cancelEdit();
    onEditAndResend(idx, trimmed);
  }

  return (
    <div aria-live="polite" className="flex-1 overflow-y-auto px-4 py-6 sm:px-6">
      <div className="mx-auto flex h-full max-w-3xl flex-col gap-5">
        {messages.length === 0 ? (
          <div className="flex flex-1 min-h-[300px] flex-col items-center justify-center text-center">
            <div className="max-w-md rounded-2xl border border-[#07212B]/10 bg-[#F7FAFB] px-6 py-6 dark:border-white/10 dark:bg-[#0D2A36]">
              <p className="font-display text-base font-semibold text-[#07212B] dark:text-[#EDF6F8]">
                {mode === 'brain' ? 'Astras Brain Ready' : 'Unified AI Chat'}
              </p>
              <p className="mt-1.5 text-sm leading-relaxed text-[#4B6470] dark:text-[#A9C2CA]">
                {mode === 'brain'
                  ? 'Route goals through 0-token tools, specialist templates, and grounded verification.'
                  : 'Chat directly on free-tier models with optional consented memory context.'}
              </p>
            </div>
          </div>
        ) : indexedMessages.length === 0 ? (
          <div className="flex flex-1 min-h-[200px] flex-col items-center justify-center text-center">
            <p className="text-sm text-[#4B6470] dark:text-[#A9C2CA]">
              No messages match &ldquo;{searchQuery.trim()}&rdquo;.
            </p>
          </div>
        ) : (
          indexedMessages.map(({ msg, idx }) => {
            const isUser = msg.role === 'user';
            const isEditing = isUser && editingId === msg.id;
            return (
              <article
                key={msg.id}
                className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                    isUser
                      ? `${isEditing ? 'w-full max-w-[90%]' : 'max-w-[85%]'} border border-[#0C7C92]/30 bg-[#07212B] text-white`
                      : msg.isError
                        ? 'max-w-full border border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-200'
                        : 'max-w-full border border-[#07212B]/10 bg-[#F7FAFB] text-[#07212B] dark:border-white/10 dark:bg-[#0D2A36] dark:text-[#EDF6F8]'
                  }`}
                >
                  <div className="mb-1 flex items-center justify-between gap-4 text-[11px] opacity-75">
                    <span className="font-semibold">{isUser ? 'You' : 'Astras AI'}</span>
                    {!isUser && msg.modelId && (
                      <span className="font-mono text-[10px]">{msg.modelId}</span>
                    )}
                  </div>
                  {isEditing ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        submitEdit(idx);
                      }}
                      className="space-y-2"
                    >
                      <textarea
                        value={editDraft}
                        onChange={(e) => setEditDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') cancelEdit();
                        }}
                        rows={3}
                        autoFocus
                        aria-label="Edit message before resending"
                        className="w-full rounded-xl border border-white/25 bg-white/10 px-3 py-2 text-sm text-white placeholder:text-white/60 focus:border-[#18C4D8] focus:outline-none"
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={cancelEdit}
                          className="inline-flex items-center gap-1 rounded-lg border border-white/25 px-2.5 py-1 text-[11px] font-medium text-white/90 hover:bg-white/10"
                        >
                          <X className="h-3 w-3" />
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={!editDraft.trim() || isGenerating}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#0C7C92] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#0A677A] disabled:opacity-50"
                        >
                          <Send className="h-3 w-3" />
                          Save &amp; resend
                        </button>
                      </div>
                    </form>
                  ) : isUser || msg.isError ? (
                    <p className="whitespace-pre-wrap break-words">{msg.content}</p>
                  ) : (
                    extractA2UiSegments(msg.content).map((seg, segIdx) =>
                      seg.type === 'a2ui' ? (
                        <A2UiArtifactCard key={`${msg.id}-a2ui-${segIdx}`} block={seg.block} />
                      ) : (
                        <p
                          key={`${msg.id}-txt-${segIdx}`}
                          className="whitespace-pre-wrap break-words"
                        >
                          {seg.content}
                        </p>
                      )
                    )
                  )}
                </div>

                {isUser && !isEditing && onEditAndResend && (
                  <div className="mt-1 flex items-center gap-1 pr-1">
                    <button
                      type="button"
                      onClick={() => startEdit(msg)}
                      disabled={isGenerating}
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-[#4B6470] transition-colors hover:bg-[#EDF4F6] hover:text-[#07212B] disabled:opacity-50 dark:text-[#A9C2CA] dark:hover:bg-white/10 dark:hover:text-white"
                    >
                      <Pencil className="h-3 w-3" />
                      Edit
                    </button>
                  </div>
                )}

                {!isUser && (
                  <div className="mt-1.5 flex flex-wrap items-center gap-1 pl-1">
                    <button
                      type="button"
                      onClick={() => onCopy(msg.id, msg.content)}
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-[#4B6470] transition-colors hover:bg-[#EDF4F6] hover:text-[#07212B] dark:text-[#A9C2CA] dark:hover:bg-white/10 dark:hover:text-white"
                    >
                      {copiedId === msg.id ? (
                        <>
                          <Check className="h-3 w-3 text-[#0C7C92]" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" />
                          Copy
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => onRetry(idx)}
                      disabled={isGenerating}
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-[#4B6470] transition-colors hover:bg-[#EDF4F6] hover:text-[#07212B] disabled:opacity-50 dark:text-[#A9C2CA] dark:hover:bg-white/10 dark:hover:text-white"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Retry
                    </button>

                    {!msg.isError && (
                      <button
                        type="button"
                        onClick={() => onDraftMemory(msg.content.slice(0, 480))}
                        className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-[#4B6470] transition-colors hover:bg-[#EDF4F6] hover:text-[#07212B] dark:text-[#A9C2CA] dark:hover:bg-white/10 dark:hover:text-white"
                      >
                        <BookmarkPlus className="h-3 w-3" />
                        Save Memory
                      </button>
                    )}
                  </div>
                )}
              </article>
            );
          })
        )}
        <div ref={streamEndRef} />
      </div>
    </div>
  );
}
