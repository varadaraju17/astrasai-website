'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  Bot,
  Maximize2,
  MessageCircle,
  Minimize2,
  RotateCcw,
  Sparkles,
  Square,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import ChatMessageItem from '@/components/features/chat/ChatMessageItem';
import ChatWelcome from '@/components/features/chat/ChatWelcome';
import { useAstraChat } from '@/components/features/chat/useAstraChat';

export default function AskAI() {
  const [isOpen, setIsOpen] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [query, setQuery] = useState('');
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const { messages, isLoading, resetChat, stopGenerating, ensureWelcome, sendMessage, regenerate } =
    useAstraChat();

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  useEffect(() => {
    if (!isOpen) return;
    const timer = setTimeout(() => textareaRef.current?.focus(), 180);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', onKey);
    };
  }, [isOpen]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 128)}px`;
  }, [query]);

  const handleOpen = () => {
    setIsOpen(true);
    ensureWelcome();
  };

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
    <>
      <AnimatePresence>
        {!isOpen && (
          <>
            <motion.a
              href="https://wa.me/918197489255"
              target="_blank"
              rel="noopener noreferrer"
              initial={{ scale: 0, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0, opacity: 0, y: 20 }}
              whileHover={{ scale: 1.08, y: -2 }}
              whileTap={{ scale: 0.95 }}
              className="fixed bottom-[5.5rem] right-6 w-14 h-14 rounded-full z-50 group flex items-center justify-center cursor-pointer shadow-[0_4px_15px_rgba(37,211,102,0.3)] hover:shadow-[0_8px_25px_rgba(37,211,102,0.5)] transition-all duration-300"
              aria-label="Chat on WhatsApp"
              style={{ marginBottom: 'env(safe-area-inset-bottom, 0)' }}
            >
              <div className="absolute inset-0 rounded-full bg-[#25D366]/20 animate-ping duration-[2s] pointer-events-none" />
              <div className="relative w-full h-full rounded-full bg-[#25D366] flex items-center justify-center transition-transform duration-300 group-hover:scale-105">
                <MessageCircle className="w-7 h-7 text-white" />
              </div>
            </motion.a>

            <motion.button
              type="button"
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0, opacity: 0 }}
              whileHover={{ scale: 1.08, y: -2 }}
              whileTap={{ scale: 0.95 }}
              onClick={handleOpen}
              className="fixed bottom-6 right-6 w-14 h-14 rounded-full z-50 group flex items-center justify-center shadow-[0_8px_28px_rgba(59,130,246,0.4)] hover:shadow-[0_12px_36px_rgba(59,130,246,0.6)] transition-all duration-300"
              aria-label="Ask AI Assistant"
              style={{ marginBottom: 'env(safe-area-inset-bottom, 0)' }}
            >
              <div className="aurora-btn relative w-full h-full rounded-full flex items-center justify-center">
                <Sparkles className="w-6 h-6 text-white" />
              </div>
            </motion.button>
          </>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {isOpen && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-6 pointer-events-none">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsOpen(false)}
              className="absolute inset-0 bg-black/75 backdrop-blur-md pointer-events-auto"
            />

            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Astra AI Assistant"
              layout
              initial={{ opacity: 0, y: 36, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 36, scale: 0.96 }}
              transition={{ type: 'spring', damping: 28, stiffness: 320 }}
              className={`relative w-full ${
                isExpanded
                  ? 'sm:max-w-[820px] h-[92vh] sm:h-[86vh]'
                  : 'sm:max-w-[540px] h-[88vh] sm:h-[720px]'
              } bg-[#0B101C]/[0.98] backdrop-blur-2xl rounded-t-3xl sm:rounded-[26px] border border-white/[0.1] shadow-[0_24px_80px_rgba(0,0,0,0.85)] overflow-hidden flex flex-col pointer-events-auto transition-[max-width,height] duration-300`}
            >
              <div className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-80 h-48 rounded-full bg-[#3B82F6]/[0.14] blur-3xl" />
              <div className="pointer-events-none absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-[#60A5FA]/50 to-transparent" />

              <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between bg-white/[0.02] relative z-10">
                <div className="flex items-center gap-3.5">
                  <div className="relative">
                    <div className="w-10 h-10 rounded-2xl bg-[#3B82F6]/15 border border-[#60A5FA]/35 flex items-center justify-center">
                      <Bot className="w-5 h-5 text-[#93C5FD]" />
                    </div>
                    <span
                      className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-[#0B101C] ${
                        isLoading ? 'bg-[#60A5FA]' : 'bg-emerald-400'
                      }`}
                    />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-[15px] font-display font-bold text-white tracking-tight">
                        Astra AI
                      </h2>
                      <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-[#3B82F6]/15 border border-[#60A5FA]/30 text-[#93C5FD]">
                        {isLoading ? 'Responding…' : 'Pro'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400">Astras AI Assistant • Instant Answers</p>
                  </div>
                </div>

                <div className="flex items-center gap-1">
                  {messages.length > 1 && (
                    <button
                      type="button"
                      onClick={resetChat}
                      aria-label="New chat"
                      className="p-2 rounded-xl hover:bg-white/[0.07] text-slate-400 hover:text-white transition-colors"
                    >
                      <RotateCcw className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setIsExpanded((prev) => !prev)}
                    aria-label={isExpanded ? 'Compact view' : 'Expand view'}
                    className="hidden sm:flex p-2 rounded-xl hover:bg-white/[0.07] text-slate-400 hover:text-white transition-colors"
                  >
                    {isExpanded ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsOpen(false)}
                    aria-label="Close chat"
                    className="p-2 rounded-xl hover:bg-white/[0.07] text-slate-400 hover:text-white transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto px-5 py-6 space-y-6 relative z-10">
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
                      onCloseChat={() => setIsOpen(false)}
                    />
                  ))
                )}

                {isLoading && messages[messages.length - 1]?.role === 'user' && (
                  <div className="flex items-start gap-3">
                    <div className="w-7 h-7 rounded-xl bg-[#3B82F6]/15 border border-[#60A5FA]/30 flex items-center justify-center flex-shrink-0 mt-0.5">
                      <Bot className="w-4 h-4 text-[#93C5FD] animate-pulse" />
                    </div>
                    <div className="flex items-center gap-1.5 py-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#60A5FA] animate-bounce [animation-delay:0ms]" />
                      <span className="w-1.5 h-1.5 rounded-full bg-[#3B82F6] animate-bounce [animation-delay:150ms]" />
                      <span className="w-1.5 h-1.5 rounded-full bg-[#93C5FD] animate-bounce [animation-delay:300ms]" />
                    </div>
                  </div>
                )}

                <div ref={messagesEndRef} />
              </div>

              <div className="px-4 pt-3 pb-4 bg-[#05070E]/95 border-t border-white/[0.08] relative z-10">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleSend(query);
                  }}
                >
                  <div className="relative flex items-end gap-2 bg-[#0B101C] focus-within:bg-[#0E1424] rounded-2xl border border-white/[0.1] focus-within:border-[#3B82F6]/60 px-3.5 py-2.5 transition-all">
                    <textarea
                      ref={textareaRef}
                      rows={1}
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          void handleSend(query);
                        }
                      }}
                      placeholder="Ask Astra anything..."
                      className="flex-1 max-h-32 py-1 bg-transparent text-[13.5px] sm:text-[14px] text-white placeholder-slate-500 focus:outline-none resize-none leading-relaxed"
                    />
                    {isLoading ? (
                      <button
                        type="button"
                        onClick={stopGenerating}
                        aria-label="Stop generating"
                        className="w-8 h-8 rounded-xl bg-pink-500/20 border border-pink-400/30 text-pink-300 hover:bg-pink-500/30 flex items-center justify-center flex-shrink-0 transition-colors"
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
                <div className="mt-2 flex items-center justify-between px-1 text-[10.5px] text-slate-500">
                  <span>Enter to send • Shift+Enter for new line</span>
                  <span>Astras AI</span>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
