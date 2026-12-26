'use client';

import React from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { Bot, Calendar, Check, Copy, MessageCircle, RefreshCw } from 'lucide-react';
import type { ChatMessage } from '@/types';
import { shouldShowBookingCta } from '@/lib/ai/quoteIntent';
import MarkdownRenderer from '@/components/features/chat/MarkdownRenderer';

interface ChatMessageItemProps {
  messages: ChatMessage[];
  index: number;
  isLoading: boolean;
  copiedIndex: number | null;
  onCopy: (content: string, index: number) => void;
  onRegenerate: () => void;
  onCloseChat: () => void;
}

export default function ChatMessageItem({
  messages,
  index,
  isLoading,
  copiedIndex,
  onCopy,
  onRegenerate,
  onCloseChat,
}: ChatMessageItemProps) {
  const msg = messages[index];
  const isLastAssistant = msg.role === 'assistant' && index === messages.length - 1;

  if (msg.role === 'user') {
    return (
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex justify-end"
      >
        <div className="max-w-[82%] break-words px-4 py-2.5 rounded-2xl rounded-br-md bg-[#3B82F6]/20 border border-[#60A5FA]/30 text-[#0F172A] text-[13.5px] sm:text-[14px] leading-relaxed">
          {msg.content}
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="group/msg flex items-start gap-3"
    >
      <div className="w-7 h-7 rounded-xl bg-[#3B82F6]/15 border border-[#60A5FA]/30 flex items-center justify-center flex-shrink-0 mt-0.5">
        <Bot className="w-4 h-4 text-[#1D4ED8]" />
      </div>
      <div className="flex-1 min-w-0">
        {msg.content ? (
          <MarkdownRenderer content={msg.content} />
        ) : (
          <div className="flex items-center gap-1.5 py-2">
            <span className="w-1.5 h-1.5 rounded-full bg-[#60A5FA] animate-bounce [animation-delay:0ms]" />
            <span className="w-1.5 h-1.5 rounded-full bg-[#3B82F6] animate-bounce [animation-delay:150ms]" />
            <span className="w-1.5 h-1.5 rounded-full bg-[#93C5FD] animate-bounce [animation-delay:300ms]" />
          </div>
        )}

        {msg.content && index > 0 && (
          <>
            {shouldShowBookingCta(messages, index) && !isLoading && (
              <div className="mt-3 pt-3 border-t border-slate-200 flex flex-wrap items-center gap-2">
                <Link
                  href="/contact"
                  onClick={onCloseChat}
                  className="aurora-btn inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[11.5px] font-semibold"
                >
                  <Calendar className="w-3 h-3" />
                  Book Free Call
                </Link>
                <a
                  href="https://wa.me/918197489255"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-slate-200 bg-slate-50 hover:border-[#60A5FA]/50 text-[#0F172A] text-[11.5px] font-medium transition-colors"
                >
                  <MessageCircle className="w-3 h-3 text-[#2563EB]" />
                  WhatsApp Us
                </a>
              </div>
            )}

            <div className="mt-2 flex items-center gap-3 opacity-100 sm:opacity-0 sm:group-hover/msg:opacity-100 sm:focus-within:opacity-100 transition-opacity">
              <button
                type="button"
                onClick={() => onCopy(msg.content, index)}
                className="flex items-center gap-1 text-[11px] text-[#475569] hover:text-sky-700 transition-colors"
              >
                {copiedIndex === index ? (
                  <>
                    <Check className="w-3 h-3 text-emerald-700" />
                    <span className="text-emerald-700 font-medium">Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    <span>Copy</span>
                  </>
                )}
              </button>
              {isLastAssistant && !isLoading && (
                <button
                  type="button"
                  onClick={onRegenerate}
                  className="flex items-center gap-1 text-[11px] text-[#475569] hover:text-[#1D4ED8] transition-colors"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Regenerate</span>
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </motion.div>
  );
}
