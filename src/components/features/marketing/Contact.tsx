'use client';

import React from 'react';
import { motion } from 'framer-motion';
import {
  Mail,
  Phone,
  MapPin,
  MessageCircle,
  Instagram,
  Linkedin,
  Youtube,
  Facebook,
} from 'lucide-react';
import { BRAND, SOCIAL_LINKS } from '@/data/siteData';
import { WorkingContactForm } from '@/components/features/home/HomeSections';
import Breadcrumb from '@/components/ui/Breadcrumb';

const SOCIALS = [
  { name: 'Instagram', icon: Instagram, href: SOCIAL_LINKS.instagram },
  { name: 'LinkedIn', icon: Linkedin, href: SOCIAL_LINKS.linkedin },
  { name: 'Facebook', icon: Facebook, href: SOCIAL_LINKS.facebook },
  { name: 'YouTube', icon: Youtube, href: SOCIAL_LINKS.youtube },
];

export default function Contact() {
  return (
    <section
      id="contact"
      className="min-h-screen text-[#0F172A] pt-32 pb-24 relative overflow-hidden"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-48 left-1/2 -translate-x-1/2 w-[1100px] h-[520px] opacity-60"
        style={{
          background:
            'radial-gradient(ellipse 60% 55% at 45% 15%, rgba(14,165,233,0.14), rgba(16,185,129,0.08) 45%, rgba(245,158,11,0.06) 70%, transparent 82%)',
          filter: 'blur(60px)',
        }}
      />

      <div className="container-width relative z-10">
        <div className="mb-6">
          <Breadcrumb items={[{ label: 'Home', href: '/' }, { label: 'Contact' }]} />
        </div>

        <div className="grid lg:grid-cols-12 gap-12 items-start">
          {/* Left Column */}
          <motion.div
            initial={false}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="lg:col-span-5 space-y-6"
          >
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-sky-200/80 bg-sky-50/90 text-sky-700 dark:border-[#22D3EE]/35 dark:bg-[#22D3EE]/15 dark:text-[#67E8F9] text-xs font-mono uppercase tracking-[0.16em]">
              <span className="w-1.5 h-1.5 rounded-full bg-sky-500 dark:bg-[#22D3EE]" />
              Get In Touch
            </div>

            <h1 className="text-4xl sm:text-5xl font-bold tracking-[-0.035em] leading-[1.06] text-[#07212B]">
              Let&apos;s Build{' '}
              <span className="font-editorial italic font-normal text-[#0C7C92]">The Future</span>
            </h1>

            <p className="text-base text-slate-600 leading-relaxed">
              Ready to transform your business with AI? Reach out directly or share your project
              brief for a free 30-minute assessment and quote within 24 hours.
            </p>

            <div className="space-y-3 pt-2">
              <a
                href={`mailto:${BRAND.email}`}
                className="flex items-center gap-3.5 text-sm text-slate-700 hover:text-sky-700 transition-colors"
              >
                <span className="w-10 h-10 rounded-xl porcelain-sky flex items-center justify-center text-sky-700">
                  <Mail className="w-4 h-4" />
                </span>
                <span>{BRAND.email}</span>
              </a>

              <a
                href="tel:+918197489255"
                className="flex items-center gap-3.5 text-sm text-slate-700 hover:text-emerald-700 transition-colors"
              >
                <span className="w-10 h-10 rounded-xl porcelain-mint flex items-center justify-center text-emerald-700">
                  <Phone className="w-4 h-4" />
                </span>
                <span>{BRAND.phone}</span>
              </a>

              <a
                href={BRAND.whatsapp}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-3.5 text-sm text-slate-700 hover:text-emerald-700 transition-colors"
              >
                <span className="w-10 h-10 rounded-xl porcelain-mint flex items-center justify-center text-emerald-700">
                  <MessageCircle className="w-4 h-4" />
                </span>
                <span>Chat on WhatsApp</span>
              </a>

              <div className="flex items-center gap-3.5 text-sm text-slate-600">
                <span className="w-10 h-10 rounded-xl porcelain-amber flex items-center justify-center text-amber-700">
                  <MapPin className="w-4 h-4" />
                </span>
                <span>{BRAND.location}</span>
              </div>
            </div>

            <div className="pt-6 border-t border-slate-200/70">
              <p className="text-xs font-mono uppercase tracking-[0.16em] text-slate-500 mb-3">
                Connect
              </p>
              <div className="flex flex-wrap gap-2.5">
                {SOCIALS.map((s) => {
                  const Icon = s.icon;
                  return (
                    <a
                      key={s.name}
                      href={s.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={s.name}
                      className="p-2.5 rounded-xl bg-white/90 border border-slate-200/90 text-slate-600 hover:text-sky-700 hover:border-sky-300 transition-colors shadow-sm"
                    >
                      <Icon className="w-4 h-4" />
                    </a>
                  );
                })}
                <a
                  href={SOCIAL_LINKS.twitter}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="X (Twitter)"
                  className="p-2.5 rounded-xl bg-white/90 border border-slate-200/90 text-slate-600 hover:text-sky-700 hover:border-sky-300 transition-colors shadow-sm"
                >
                  <svg
                    viewBox="0 0 24 24"
                    fill="currentColor"
                    className="w-4 h-4"
                    aria-hidden="true"
                  >
                    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                  </svg>
                </a>
              </div>
            </div>
          </motion.div>

          {/* Right Column Form */}
          <motion.div
            initial={false}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="lg:col-span-7 rounded-3xl porcelain-sky p-7 sm:p-10"
          >
            <h2 className="text-2xl font-bold text-[#07212B] mb-6">Send a Project Brief</h2>
            <WorkingContactForm />
          </motion.div>
        </div>
      </div>
    </section>
  );
}
