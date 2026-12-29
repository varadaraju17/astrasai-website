'use client';

import React from 'react';
import { motion } from 'framer-motion';
import { Code2, Cpu, Globe, Layers, Sparkles } from 'lucide-react';

const QUICK_CARDS = [
  {
    icon: Globe,
    title: 'AI Websites',
    subtitle: 'Pricing & 2–6 week timelines',
    prompt: 'What is the pricing and timeline for an AI website?',
  },
  {
    icon: Cpu,
    title: 'Custom AI Agents',
    subtitle: '24/7 support & sales automation',
    prompt: 'Tell me about your Custom AI Agents and benefits.',
  },
  {
    icon: Layers,
    title: 'Scope a SaaS MVP',
    subtitle: 'Architecture, stack & milestones',
    prompt: 'Help me scope a B2B SaaS MVP with auth, billing, and a clear 4-week milestone plan.',
  },
  {
    icon: Code2,
    title: 'Debug a Next.js API',
    subtitle: 'Route handlers, streaming & errors',
    prompt: 'Help me debug a Next.js App Router API route that returns intermittent 500 errors.',
  },
];

export default function ChatWelcome({
  onSelectPrompt,
}: {
  onSelectPrompt: (prompt: string) => void;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex flex-col items-center text-center pt-4 pb-2 space-y-6"
    >
      <div className="w-16 h-16 rounded-3xl bg-[#0C7C92]/10 border border-[#18C4D8]/35 dark:bg-[#102F3D] dark:border-[#22D3EE]/30 flex items-center justify-center">
        <Sparkles className="w-7 h-7 text-[#0C7C92] dark:text-[#22D3EE]" />
      </div>

      <div className="space-y-2 max-w-md">
        <h3 className="text-xl font-display font-bold text-[#07212B] dark:text-[#ECF6F9]">
          How can I help you today?
        </h3>
        <p className="text-[13.5px] text-slate-600 dark:text-[#B4CED7] leading-relaxed">
          Ask about Astras AI services, pricing, and timelines—or ask any coding, strategy, or
          general question.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full text-left pt-2">
        {QUICK_CARDS.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.title}
              type="button"
              onClick={() => onSelectPrompt(card.prompt)}
              className="group/card p-3.5 rounded-2xl bg-[#EDF4F6]/60 hover:bg-[#EDF4F6] border border-[#07212B]/10 hover:border-[#0C7C92]/40 dark:bg-[#102F3D] dark:hover:bg-[#153949] dark:border-white/10 transition-all duration-200 flex items-start gap-3"
            >
              <div className="p-2 rounded-xl bg-white border border-[#07212B]/10 group-hover/card:border-[#0C7C92]/30 dark:bg-[#0B232E] dark:border-white/10 transition-colors">
                <Icon className="w-4 h-4 text-[#0C7C92] dark:text-[#22D3EE]" />
              </div>
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-[#07212B] group-hover/card:text-[#0C7C92] dark:text-[#ECF6F9] dark:group-hover/card:text-[#22D3EE] transition-colors">
                  {card.title}
                </p>
                <p className="text-[11.5px] text-slate-600 dark:text-[#9CBCC7] truncate">
                  {card.subtitle}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </motion.div>
  );
}
