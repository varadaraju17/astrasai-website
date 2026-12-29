'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ArrowUp, Bot, Maximize2, Minimize2, RotateCcw, Square, X } from 'lucide-react';
import { useReducedMotion } from 'framer-motion';
import { useModalDialog } from '@/components/ui/useModalDialog';
import ChatMessageItem from '@/components/features/chat/ChatMessageItem';
import ChatWelcome from '@/components/features/chat/ChatWelcome';
import { useAstraChat } from '@/components/features/chat/useAstraChat';

export default function AskAI({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const dialogRef = useModalDialog(isOpen);
  const reducedMotion = useReducedMotion();
  const [isExpanded, setIsExpanded] = useState(false);
  const [query, setQuery] = useState('');
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
  const [copyFailedIndex, setCopyFailedIndex] = useState<number | null>(null);
  const messagesRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const stickToBottomRef = useRef(true);
  const { messages, isLoading, resetChat, stopGenerating, sendMessage, regenerate } =
    useAstraChat();

  useEffect(() => {
    const list = messagesRef.current;
    if (isOpen && list && messages.length > 1 && stickToBottomRef.current) {
      list.scrollTo({ top: list.scrollHeight, behavior: reducedMotion ? 'auto' : 'smooth' });
    }
  }, [isOpen, messages, reducedMotion]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 128)}px`;
  }, [isOpen, query]);

  const handleCopy = async (text: string, idx: number) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopyFailedIndex(null);
      setCopiedIndex(idx);
      setTimeout(() => setCopiedIndex((prev) => (prev === idx ? null : prev)), 1500);
    } catch {
      setCopiedIndex(null);
      setCopyFailedIndex(idx);
      setTimeout(() => setCopyFailedIndex((prev) => (prev === idx ? null : prev)), 2000);
    }
  };

  const handleMessagesScroll = () => {
    const list = messagesRef.current;
    if (!list) return;
    const distanceFromBottom = list.scrollHeight - list.scrollTop - list.clientHeight;
    stickToBottomRef.current = distanceFromBottom < 96;
  };

  const handleSend = async (text: string) => {
    stickToBottomRef.current = true;
    const sent = await sendMessage(text);
    if (sent) setQuery('');
  };

  const showWelcomeGrid = messages.length === 1 && !isLoading;

  return (
    <dialog
      id="astra-chat-dialog"
      ref={dialogRef}
      aria-label="Astra AI Assistant"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className={`fixed inset-x-0 bottom-0 top-auto m-auto w-full max-w-none overflow-hidden rounded-t-3xl border border-slate-200/90 bg-white p-0 text-slate-900 shadow-[0_24px_70px_-20px_rgba(7,33,43,0.28)] transition-[max-width,height] duration-300 motion-reduce:transition-none backdrop:bg-[#07212B]/40 backdrop:backdrop-blur-sm sm:inset-y-0 sm:max-h-[calc(100dvh-3rem)] sm:rounded-3xl ${
        isExpanded
          ? 'h-[92dvh] sm:h-[86dvh] sm:max-w-[820px]'
          : 'h-[88dvh] sm:h-[720px] sm:max-w-[540px]'
      }`}
    >
      {isOpen && (
        <div className="relative flex h-full flex-col overflow-hidden">
          <div className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-80 h-48 rounded-full bg-[#18C4D8]/15 blur-3xl" />
          <div className="pointer-events-none absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-[#18C4D8]/50 to-transparent" />

          <div className="px-5 py-4 border-b border-slate-200/80 flex items-center justify-between porcelain-sidebar relative z-10">
            <div className="flex min-w-0 items-center gap-3.5">
              <div className="relative">
                <div className="w-10 h-10 rounded-2xl bg-[#0C7C92]/10 border border-[#0C7C92]/25 dark:bg-[#102F3D] dark:border-[#22D3EE]/30 flex items-center justify-center">
                  <Bot className="w-5 h-5 text-[#0C7C92] dark:text-[#22D3EE]" />
                </div>
                <span
                  className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-white dark:border-[#0B232E] ${
                    isLoading ? 'bg-[#18C4D8]' : 'bg-emerald-500'
                  }`}
                />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-[15px] font-display font-bold text-[#07212B] dark:text-[#ECF6F9] tracking-tight">
                    Astra AI
                  </h2>
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200/80 text-emerald-700 dark:bg-emerald-500/15 dark:border-emerald-400/30 dark:text-emerald-200">
                    {isLoading ? 'Responding…' : 'Live'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-[#9CBCC7]">
                  Astras AI Assistant • Instant Answers
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1">
              {messages.length > 1 && (
                <button
                  type="button"
                  onClick={resetChat}
                  aria-label="New chat"
                  className="p-2 rounded-xl hover:bg-slate-100 text-slate-600 hover:text-[#07212B] transition-colors"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsExpanded((prev) => !prev)}
                aria-label={isExpanded ? 'Compact view' : 'Expand view'}
                className="hidden sm:flex p-2 rounded-xl hover:bg-slate-100 text-slate-600 hover:text-[#07212B] transition-colors"
              >
                {isExpanded ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={() => onClose()}
                aria-label="Close chat"
                className="p-2 rounded-xl hover:bg-slate-100 text-slate-600 hover:text-[#07212B] transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div
            ref={messagesRef}
            onScroll={handleMessagesScroll}
            className="min-h-0 flex-1 overflow-y-auto px-5 py-6 space-y-6 relative z-10"
          >
            {showWelcomeGrid ? (
              <ChatWelcome onSelectPrompt={(prompt) => void handleSend(prompt)} />
            ) : (
              messages.map((msg, i) => (
                <ChatMessageItem
                  key={msg.id}
                  messages={messages}
                  index={i}
                  isLoading={isLoading}
                  copiedIndex={copiedIndex}
                  copyFailedIndex={copyFailedIndex}
                  onCopy={(text, idx) => void handleCopy(text, idx)}
                  onRegenerate={() => void regenerate()}
                  onCloseChat={() => onClose()}
                />
              ))
            )}

            {isLoading && messages[messages.length - 1]?.role === 'user' && (
              <div className="flex items-start gap-3">
                <div className="w-7 h-7 rounded-xl bg-[#0C7C92]/10 border border-[#18C4D8]/30 flex items-center justify-center flex-shrink-0 mt-0.5">
                  <Bot className="w-4 h-4 text-[#0C7C92] animate-pulse" />
                </div>
                <div className="flex items-center gap-1.5 py-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#18C4D8] animate-bounce [animation-delay:0ms]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-[#0C7C92] animate-bounce [animation-delay:150ms]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-[#07212B]/40 animate-bounce [animation-delay:300ms]" />
                </div>
              </div>
            )}
          </div>

          <div className="px-4 pt-3 pb-4 bg-[#EDF4F6]/60 border-t border-slate-200 dark:bg-[#081E27] dark:border-white/10 relative z-10">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSend(query);
              }}
            >
              <div className="relative flex items-end gap-2 bg-white focus-within:bg-[#EFF5F7]/50 rounded-2xl border border-[#07212B]/15 focus-within:border-[#0C7C92] dark:bg-[#0F2D3A] dark:focus-within:bg-[#133442] dark:border-white/15 dark:focus-within:border-[#22D3EE] px-3.5 py-2.5 transition-all shadow-sm">
                <textarea
                  ref={textareaRef}
                  data-initial-focus
                  aria-label="Ask Astra anything"
                  rows={1}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      void handleSend(query);
                    }
                  }}
                  placeholder="Ask Astra anything..."
                  className="min-w-0 flex-1 max-h-32 py-1 bg-transparent text-base sm:text-[14.5px] text-[#07212B] placeholder-slate-500 dark:text-[#ECF6F9] dark:placeholder-[#7FA0AD] focus:outline-none resize-none leading-relaxed"
                />
                {isLoading ? (
                  <button
                    type="button"
                    onClick={stopGenerating}
                    aria-label="Stop generating"
                    className="w-8 h-8 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 hover:bg-rose-100 dark:bg-rose-500/20 dark:border-rose-400/30 dark:text-rose-200 dark:hover:bg-rose-500/30 flex items-center justify-center flex-shrink-0 transition-colors"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={!query.trim()}
                    aria-label="Send message"
                    className="aurora-btn w-8 h-8 rounded-xl disabled:opacity-30 flex items-center justify-center flex-shrink-0 disabled:shadow-none"
                  >
                    <ArrowUp className="w-4 h-4 stroke-[2.5]" />
                  </button>
                )}
              </div>
            </form>
            <div className="mt-2 flex items-center justify-between px-1 text-[10.5px] text-slate-500 dark:text-[#8FB0BC]">
              <span>Enter to send • Shift+Enter for new line</span>
              <span>Astras AI</span>
            </div>
          </div>
        </div>
      )}
    </dialog>
  );
}
