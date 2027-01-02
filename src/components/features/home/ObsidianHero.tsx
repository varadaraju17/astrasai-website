'use client';

import React, { useRef } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowDown, ArrowRight, ShieldCheck } from 'lucide-react';
import { BRAND } from '@/data/siteData';

const PROOF_ITEMS = [
  { value: '11', label: 'Live AI Studios', accent: false },
  { value: '~28s', label: 'First Live Preview', accent: true },
  { value: '0', label: 'Exposed Client Keys', accent: false },
  { value: '1–4 wks', label: 'Web & MVP Launches', accent: false },
] as const;

export default function ObsidianHero() {
  const parallaxRef = useRef<HTMLDivElement>(null);
  const prefersReducedMotion = useReducedMotion();

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (prefersReducedMotion || !parallaxRef.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    parallaxRef.current.style.transform = `translate3d(${(-nx * 14).toFixed(2)}px, ${(-ny * 10).toFixed(2)}px, 0)`;
  };

  const handlePointerLeave = () => {
    if (!parallaxRef.current) return;
    parallaxRef.current.style.transform = 'translate3d(0, 0, 0)';
  };

  return (
    <section
      id="home"
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className="astras-hero relative flex min-h-[100svh] w-full flex-col justify-between overflow-hidden pt-24 lg:min-h-[min(100svh,880px)] lg:pt-20"
    >
      {/* Desktop full-bleed right-biased 3D stage with crisp alpha mask (zero fog wall) */}
      <div
        className="astras-hero-visual-mask pointer-events-none absolute bottom-16 right-0 top-0 left-[22%] z-0 hidden overflow-hidden lg:block"
        aria-hidden="true"
      >
        <div
          ref={parallaxRef}
          className="absolute -inset-6 transition-transform duration-300 ease-out will-change-transform"
        >
          <Image
            src="/images/hero-ai-light.webp"
            alt=""
            fill
            priority
            quality={75}
            sizes="80vw"
            className="astras-hero-img-drift block object-cover object-[76%_44%] dark:hidden"
          />
          <Image
            src="/images/hero-ai-dark.webp"
            alt=""
            fill
            priority
            quality={75}
            sizes="80vw"
            className="astras-hero-img-drift hidden object-cover object-[76%_44%] dark:block"
          />
        </div>

        {/* Luminous cyan pulse around the optical glass scanner gate */}
        <div
          className="astras-hero-scan-glow pointer-events-none absolute right-[12%] top-[16%] h-[30vw] max-h-[460px] w-[30vw] max-w-[460px] rounded-full blur-3xl"
          style={{
            background:
              'radial-gradient(circle, rgba(24,196,216,0.22) 0%, rgba(12,124,146,0.08) 48%, transparent 74%)',
          }}
        />
      </div>

      {/* Main Centered Container */}
      <div className="relative z-10 mx-auto flex w-full max-w-[1260px] flex-1 flex-col justify-center px-5 pt-4 pb-10 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8 lg:py-12">
        {/* Left Editorial Column */}
        <motion.div
          initial={false}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="max-w-[560px]"
        >
          {/* Architectural Eyebrow Pill */}
          <div className="astras-hero-eyebrow mb-6 inline-flex items-center gap-2.5 rounded-full px-3.5 py-1.5 text-xs font-semibold">
            <span
              className="h-2 w-2 rounded-full bg-[#18C4D8]"
              style={{ boxShadow: '0 0 0 4px rgba(24,196,216,0.22)' }}
              aria-hidden="true"
            />
            <span>{BRAND.badge}</span>
            <span className="h-3 w-px bg-current opacity-20" aria-hidden="true" />
            <span className="font-mono text-[11px] text-[#C97A1B] dark:text-[#E3A148]">
              Est. 2025
            </span>
          </div>

          <h1 className="astras-hero-headline font-display text-[2.65rem] font-bold leading-[1.01] tracking-[-0.042em] sm:text-[3.7rem] lg:text-[4.55rem]">
            Building the
            <br />
            Future of{' '}
            <span className="astras-hero-accent-word font-editorial pr-1 text-[1.12em] font-normal italic tracking-[-0.015em]">
              Intelligent
            </span>
            <br />
            Systems.
          </h1>

          <p className="mt-5 max-w-[465px] text-[15px] leading-[1.65] text-[#35505C] sm:mt-6 sm:text-[17px] dark:text-[#B0CBD4]">
            High-converting websites, private RAG agents, and DPDP-aligned AI workflows — engineered
            with server-only keys, strict RBAC, and zero fluff.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3.5 sm:mt-9">
            <Link
              href="/demo-preview"
              className="astras-hero-btn-primary group inline-flex min-h-[50px] items-center justify-center gap-2 rounded-full px-7 text-sm font-bold transition-all hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#18C4D8] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#051319]"
            >
              <span>Try Live Demo</span>
              <ArrowRight
                className="h-4 w-4 transition-transform group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </Link>
            <Link
              href="/contact"
              className="astras-hero-btn-secondary inline-flex min-h-[50px] items-center justify-center rounded-full px-7 text-sm font-bold transition-all hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0C7C92] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#051319]"
            >
              Start a Project
            </Link>
          </div>
        </motion.div>

        {/* Mobile / Tablet cleanly framed 3D showcase card (never obscures text!) */}
        <div className="astras-hero-mobile-frame relative mt-10 aspect-[16/10] w-full overflow-hidden rounded-2xl lg:hidden">
          <Image
            src="/images/hero-ai-light.webp"
            alt="Isometric 3D AI agent passing through a luminous teal glass scanner gate"
            fill
            priority
            quality={75}
            sizes="(max-width: 1023px) 100vw, 0vw"
            className="block object-cover object-[74%_50%] dark:hidden"
          />
          <Image
            src="/images/hero-ai-dark.webp"
            alt="Isometric 3D AI agent passing through a luminous cyan glass scanner gate"
            fill
            priority
            quality={75}
            sizes="(max-width: 1023px) 100vw, 0vw"
            className="hidden object-cover object-[74%_50%] dark:block"
          />
          <div className="astras-hero-glass-chip absolute bottom-3 left-3 inline-flex items-center gap-2 rounded-xl px-3 py-1.5 text-[11px] font-semibold">
            <ShieldCheck className="h-3.5 w-3.5 text-[#0C7C92] dark:text-[#22D3EE]" />
            <span className="text-[#07212B] dark:text-[#ECF6F9]">AI Shield Verified</span>
          </div>
        </div>

        {/* Desktop floating architectural Shield badge anchored cleanly bottom-center-right */}
        <div className="astras-hero-glass-chip pointer-events-none mt-auto hidden items-center gap-3 self-end rounded-2xl px-4 py-2.5 lg:mb-2 lg:mr-20 lg:flex">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#0C7C92]/25 bg-[#0C7C92]/10 text-[#0C7C92] dark:border-[#22D3EE]/30 dark:bg-[#22D3EE]/15 dark:text-[#22D3EE]">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="leading-tight">
            <p className="text-xs font-bold text-[#07212B] dark:text-[#ECF6F9]">
              AI Shield Gate Active
            </p>
            <p className="font-mono text-[10.5px] text-[#4A6B78] dark:text-[#8FB0BC]">
              RBAC · 2FA · 0-Token Redaction
            </p>
          </div>
        </div>
      </div>

      {/* Grounded Swiss Proof Strip + Subtle Scroll Cue */}
      <div className="astras-hero-proof-bar relative z-10 w-full">
        <div className="mx-auto flex max-w-[1260px] flex-wrap items-center justify-between gap-4 px-5 py-4 sm:px-6 lg:px-8">
          <dl className="grid w-full grid-cols-2 gap-x-6 gap-y-3 sm:flex sm:w-auto sm:flex-wrap sm:items-center sm:gap-10">
            {PROOF_ITEMS.map((item, idx) => (
              <div
                key={item.label}
                className={`flex items-baseline gap-2.5 ${idx > 0 ? 'sm:border-l sm:border-[#07212B]/[0.12] sm:pl-10 dark:sm:border-white/10' : ''}`}
              >
                <dd
                  className={`font-mono text-base font-bold tabular-nums sm:text-lg ${
                    item.accent
                      ? 'text-[#0C7C92] dark:text-[#22D3EE]'
                      : 'text-[#07212B] dark:text-[#F4FAFC]'
                  }`}
                >
                  {item.value}
                </dd>
                <dt className="text-xs font-medium text-[#4A6B78] dark:text-[#9CBCC7]">
                  {item.label}
                </dt>
              </div>
            ))}
          </dl>

          <a
            href="#services"
            className="hidden items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[#4A6B78] transition-colors hover:text-[#0C7C92] lg:inline-flex dark:text-[#8FB0BC] dark:hover:text-[#22D3EE]"
          >
            <span>Explore</span>
            <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>
      </div>
    </section>
  );
}
