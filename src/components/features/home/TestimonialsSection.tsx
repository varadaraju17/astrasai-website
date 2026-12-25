'use client';

import React from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { Star, Quote, ArrowUpRight } from 'lucide-react';

const TESTIMONIALS = [
  {
    name: 'Rajesh Kumar',
    role: 'Founder',
    company: 'TechVarta Bangalore',
    content:
      'Astras AI delivered our custom CRM solution in just 8 weeks. Our sales conversion rate grew by 45% because of their automated follow-up intelligence. Outstanding engineering.',
    rating: 5,
  },
  {
    name: 'Sneha Rao',
    role: 'Marketing Director',
    company: 'Veda Organics',
    content:
      'Their AI-powered SEO and local search strategies got us to Page 1 of Google in Bangalore in 90 days. Our organic inbound inquiries have tripled.',
    rating: 5,
  },
  {
    name: 'Dr. Ananya Hegde',
    role: 'MCA Coordinator',
    company: 'RV College of Engineering',
    content:
      "The technical mentorship provided by Astras AI for our students' final year deep learning projects was exemplary—structured, compliant, and deeply knowledgeable.",
    rating: 5,
  },
  {
    name: 'Vikram Aditya',
    role: 'CEO',
    company: 'HoloScale',
    content:
      'Building our B2B SaaS MVP with Astras AI was the best decision. They delivered a highly polished, investor-ready product in 6 weeks. Extremely professional team.',
    rating: 5,
  },
];

export default function TestimonialsSection() {
  return (
    <section className="relative z-10 border-t border-slate-900/[0.08] py-20">
      <div className="max-w-7xl mx-auto px-5 md:px-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12">
          <div>
            <p className="text-xs font-mono uppercase tracking-[0.2em] text-[#2563EB] mb-3">
              Client Proof
            </p>
            <h2 className="text-3xl sm:text-5xl font-bold tracking-[-0.03em] text-[#0F172A]">
              Trusted by Ambitious Teams
            </h2>
          </div>
          <Link
            href="/case-studies"
            className="text-xs font-semibold text-[#4F46E5] hover:text-[#0F172A] inline-flex items-center gap-1.5 transition-colors self-start md:self-auto"
          >
            Read Case Studies <ArrowUpRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="grid md:grid-cols-2 gap-5">
          {TESTIMONIALS.map((t, idx) => (
            <motion.div
              key={t.name}
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.45, delay: idx * 0.06 }}
              className="relative p-7 rounded-[22px] border border-slate-900/[0.08] bg-[#F3F5FA] hover:border-[#3B82F6]/40 transition-colors flex flex-col justify-between gap-6"
            >
              <Quote className="absolute top-6 right-7 w-9 h-9 text-slate-900/[0.05] pointer-events-none" />
              <div className="space-y-4">
                <div className="flex gap-1">
                  {Array.from({ length: t.rating }).map((_, i) => (
                    <Star key={i} className="w-4 h-4 fill-[#2563EB] text-[#2563EB]" />
                  ))}
                </div>
                <p className="text-sm sm:text-base text-[#334155] leading-relaxed">
                  &ldquo;{t.content}&rdquo;
                </p>
              </div>
              <div className="pt-4 border-t border-slate-900/[0.08]">
                <div className="font-semibold text-sm text-[#0F172A]">{t.name}</div>
                <div className="text-xs text-[#475569]">
                  {t.role}, <span className="text-[#2563EB]">{t.company}</span>
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
