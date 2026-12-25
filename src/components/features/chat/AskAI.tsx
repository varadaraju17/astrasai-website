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
  const messagesRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const { messages, isLoading, resetChat, stopGenerating, sendMessage, regenerate } =
    useAstraChat();

  useEffect(() => {
    const list = messagesRef.current;
    if (isOpen && list && messages.length > 1) {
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
      setCopiedIndex(idx);
      setTimeout(() => setCopiedIndex(null), 1500);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const handleSend = async (text: string) => {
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
      className={`fixed inset-x-0 bottom-0 top-auto m-auto w-full max-w-none overflow-hidden rounded-t-3xl border border-slate-900/[0.1] bg-[#F3F5FA] p-0 text-[#0F172A] shadow-[0_24px_80px_rgba(15,23,42,0.08)] transition-[max-width,height] duration-300 motion-reduce:transition-none backdrop:bg-black/75 backdrop:backdrop-blur-md sm:inset-y-0 sm:max-h-[calc(100dvh-3rem)] sm:rounded-[26px] ${
        isExpanded
          ? 'h-[92dvh] sm:h-[86dvh] sm:max-w-[820px]'
          : 'h-[88dvh] sm:h-[720px] sm:max-w-[540px]'
      }`}
    >
      {isOpen && (
        <div className="relative flex h-full flex-col overflow-hidden">
          <div className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-80 h-48 rounded-full bg-[#3B82F6]/[0.14] blur-3xl" />
          <div className="pointer-events-none absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-[#60A5FA]/50 to-transparent" />

          <div className="px-5 py-4 border-b border-slate-900/[0.08] flex items-center justify-between bg-slate-900/[0.03] relative z-10">
            <div className="flex min-w-0 items-center gap-3.5">
              <div className="relative">
                <div className="w-10 h-10 rounded-2xl bg-[#3B82F6]/15 border border-[#60A5FA]/35 flex items-center justify-center">
                  <Bot className="w-5 h-5 text-[#4F46E5]" />
                </div>
                <span
                  className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-[#0B101C] ${
                    isLoading ? 'bg-[#60A5FA]' : 'bg-emerald-400'
                  }`}
                />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-[15px] font-display font-bold text-[#0F172A] tracking-tight">
                    Astra AI
                  </h2>
                  <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-[#3B82F6]/15 border border-[#60A5FA]/30 text-[#4F46E5]">
                    {isLoading ? 'Responding…' : 'Pro'}
                  </span>
                </div>
                <p className="text-[11px] text-[#475569]">Astras AI Assistant • Instant Answers</p>
              </div>
            </div>

            <div className="flex items-center gap-1">
              {messages.length > 1 && (
                <button
                  type="button"
                  onClick={resetChat}
                  aria-label="New chat"
                  className="p-2 rounded-xl hover:bg-slate-900/[0.05] text-[#475569] hover:text-[#0F172A] transition-colors"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsExpanded((prev) => !prev)}
                aria-label={isExpanded ? 'Compact view' : 'Expand view'}
                className="hidden sm:flex p-2 rounded-xl hover:bg-slate-900/[0.05] text-[#475569] hover:text-[#0F172A] transition-colors"
              >
                {isExpanded ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={() => onClose()}
                aria-label="Close chat"
                className="p-2 rounded-xl hover:bg-slate-900/[0.05] text-[#475569] hover:text-[#0F172A] transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div
            ref={messagesRef}
            className="min-h-0 flex-1 overflow-y-auto px-5 py-6 space-y-6 relative z-10"
          >
            {showWelcomeGrid ? (
              <ChatWelcome onSelectPrompt={(prompt) => void handleSend(prompt)} />
            ) : (
              messages.map((_, i) => (
                <ChatMessageItem
                  key={i}
                  messages={messages}
                  index={i}
                  isLoading={isLoading}
                  copiedIndex={copiedIndex}
                  onCopy={(text, idx) => void handleCopy(text, idx)}
                  onRegenerate={() => void regenerate()}
                  onCloseChat={() => onClose()}
                />
              ))
            )}

            {isLoading && messages[messages.length - 1]?.role === 'user' && (
              <div className="flex items-start gap-3">
                <div className="w-7 h-7 rounded-xl bg-[#3B82F6]/15 border border-[#60A5FA]/30 flex items-center justify-center flex-shrink-0 mt-0.5">
                  <Bot className="w-4 h-4 text-[#4F46E5] animate-pulse" />
                </div>
                <div className="flex items-center gap-1.5 py-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#60A5FA] animate-bounce [animation-delay:0ms]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-[#3B82F6] animate-bounce [animation-delay:150ms]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-[#93C5FD] animate-bounce [animation-delay:300ms]" />
                </div>
              </div>
            )}
          </div>

          <div className="px-4 pt-3 pb-4 bg-white/95 border-t border-slate-900/[0.08] relative z-10">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSend(query);
              }}
            >
              <div className="relative flex items-end gap-2 bg-[#F3F5FA] focus-within:bg-[#F3F5FA] rounded-2xl border border-slate-900/[0.1] focus-within:border-[#3B82F6]/60 px-3.5 py-2.5 transition-all">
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
                  className="min-w-0 flex-1 max-h-32 py-1 bg-transparent text-[13.5px] sm:text-[14px] text-[#0F172A] placeholder-[#64748B] focus:outline-none resize-none leading-relaxed"
                />
                {isLoading ? (
                  <button
                    type="button"
                    onClick={stopGenerating}
                    aria-label="Stop generating"
                    className="w-8 h-8 rounded-xl bg-pink-500/20 border border-pink-400/30 text-pink-700 hover:bg-pink-500/30 flex items-center justify-center flex-shrink-0 transition-colors"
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
            <div className="mt-2 flex items-center justify-between px-1 text-[10.5px] text-[#475569]">
              <span>Enter to send • Shift+Enter for new line</span>
              <span>Astras AI</span>
            </div>
          </div>
        </div>
      )}
    </dialog>
  );
}
