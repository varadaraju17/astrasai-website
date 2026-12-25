'use client';

import React from 'react';
import { motion } from 'framer-motion';
import { Cpu, Globe, GraduationCap, Rocket, Sparkles } from 'lucide-react';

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
    icon: Rocket,
    title: 'Startup MVP',
    subtitle: 'Go from idea to launch fast',
    prompt: 'How does your Startup MVP Acceleration work?',
  },
  {
    icon: GraduationCap,
    title: 'Career & Academic',
    subtitle: 'Sudarshana Chakra mentorship',
    prompt: 'What does Sudarshana Chakra include?',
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
      <div className="w-16 h-16 rounded-3xl bg-[#3B82F6]/15 border border-[#60A5FA]/35 flex items-center justify-center">
        <Sparkles className="w-7 h-7 text-[#4F46E5]" />
      </div>

      <div className="space-y-2 max-w-md">
        <h3 className="text-xl font-display font-bold text-[#0F172A]">How can I help you today?</h3>
        <p className="text-[13.5px] text-[#475569] leading-relaxed">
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
              className="group/card p-3.5 rounded-2xl bg-white/60 hover:bg-[#F3F5FA] border border-slate-900/[0.08] hover:border-[#3B82F6]/40 transition-all duration-200 flex items-start gap-3"
            >
              <div className="p-2 rounded-xl bg-slate-900/[0.03] border border-slate-900/[0.08] group-hover/card:border-slate-900/[0.14] transition-colors">
                <Icon className="w-4 h-4 text-[#2563EB]" />
              </div>
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-[#0F172A] group-hover/card:text-[#4F46E5] transition-colors">
                  {card.title}
                </p>
                <p className="text-[11.5px] text-[#475569] truncate">{card.subtitle}</p>
              </div>
            </button>
          );
        })}
      </div>
    </motion.div>
  );
}
