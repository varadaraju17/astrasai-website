'use client';

import React from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { AlertCircle, Bot, Calendar, Check, Copy, MessageCircle, RefreshCw } from 'lucide-react';
import type { ChatMessage } from '@/types';
import { extractA2UiSegments } from '@/lib/ai/a2uiParser';
import { shouldShowBookingCta } from '@/lib/ai/quoteIntent';
import A2UiArtifactCard from '@/components/features/chat/A2UiArtifactCard';
import MarkdownRenderer from '@/components/features/chat/MarkdownRenderer';

export type ChatMessageItemModel = ChatMessage & {
  id?: string;
  isError?: boolean;
};

interface ChatMessageItemProps {
  messages: ChatMessageItemModel[];
  index: number;
  isLoading: boolean;
  copiedIndex: number | null;
  copyFailedIndex?: number | null;
  onCopy: (content: string, index: number) => void;
  onRegenerate: () => void;
  onCloseChat: () => void;
}

export default function ChatMessageItem({
  messages,
  index,
  isLoading,
  copiedIndex,
  copyFailedIndex = null,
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
        <div className="max-w-[82%] break-words px-4 py-2.5 rounded-2xl rounded-br-md bg-[#0C7C92]/15 border border-[#0C7C92]/25 text-[#07212B] text-[13.5px] sm:text-[14px] leading-relaxed">
          {msg.content}
        </div>
      </motion.div>
    );
  }

  if (msg.isError) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="group/msg flex items-start gap-3"
      >
        <div className="w-7 h-7 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-center flex-shrink-0 mt-0.5">
          <AlertCircle className="w-4 h-4 text-rose-700" />
        </div>
        <div className="flex-1 min-w-0">
          <div
            role="alert"
            className="rounded-2xl rounded-tl-md border border-rose-200/90 bg-rose-50/70 px-3.5 py-2.5 text-[13px] leading-relaxed text-rose-900"
          >
            <MarkdownRenderer content={msg.content} />
          </div>
          {isLastAssistant && !isLoading && (
            <div className="mt-2 flex items-center gap-3">
              <button
                type="button"
                onClick={onRegenerate}
                className="flex items-center gap-1 text-[11px] text-[#475569] hover:text-[#0C7C92] transition-colors"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Try again</span>
              </button>
            </div>
          )}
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
      <div className="w-7 h-7 rounded-xl bg-[#0C7C92]/10 border border-[#18C4D8]/30 flex items-center justify-center flex-shrink-0 mt-0.5">
        <Bot className="w-4 h-4 text-[#0C7C92]" />
      </div>
      <div className="flex-1 min-w-0">
        {msg.content ? (
          extractA2UiSegments(msg.content).map((seg, segIdx) =>
            seg.type === 'a2ui' ? (
              <A2UiArtifactCard key={`a2ui-${segIdx}`} block={seg.block} />
            ) : (
              <MarkdownRenderer key={`md-${segIdx}`} content={seg.content} />
            )
          )
        ) : (
          <div className="flex items-center gap-1.5 py-2">
            <span className="w-1.5 h-1.5 rounded-full bg-[#18C4D8] animate-bounce [animation-delay:0ms]" />
            <span className="w-1.5 h-1.5 rounded-full bg-[#0C7C92] animate-bounce [animation-delay:150ms]" />
            <span className="w-1.5 h-1.5 rounded-full bg-[#07212B]/40 animate-bounce [animation-delay:300ms]" />
          </div>
        )}

        {msg.content && index > 0 && (
          <>
            {!msg.isError && shouldShowBookingCta(messages, index) && !isLoading && (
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
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-[#07212B]/15 bg-[#EDF4F6]/60 hover:border-[#0C7C92]/50 text-[#07212B] text-[11.5px] font-medium transition-colors"
                >
                  <MessageCircle className="w-3 h-3 text-[#0C7C92]" />
                  WhatsApp Us
                </a>
              </div>
            )}

            <div className="mt-2 flex items-center gap-3 opacity-100 sm:opacity-0 sm:group-hover/msg:opacity-100 sm:focus-within:opacity-100 transition-opacity">
              <button
                type="button"
                onClick={() => onCopy(msg.content, index)}
                className="flex items-center gap-1 text-[11px] text-[#475569] hover:text-[#0C7C92] transition-colors"
              >
                {copiedIndex === index ? (
                  <>
                    <Check className="w-3 h-3 text-emerald-700" />
                    <span className="text-emerald-700 font-medium">Copied</span>
                  </>
                ) : copyFailedIndex === index ? (
                  <span className="text-rose-700 font-medium">Copy failed</span>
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
                  className="flex items-center gap-1 text-[11px] text-[#475569] hover:text-[#0C7C92] transition-colors"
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
