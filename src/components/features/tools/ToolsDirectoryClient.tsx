'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, ArrowUpRight, Search } from 'lucide-react';
import { StudioMark } from '@/components/ui/EnterpriseUI';
import { useDebounce } from '@/lib/hooks/useDebounce';

type ToolKind =
  'agent' | 'builder' | 'seo' | 'invoice' | 'docs' | 'evidence' | 'voice' | 'brand' | 'rag';

type StudioCategory = 'All' | 'Knowledge' | 'Creative' | 'Audits';

interface FeaturedItem {
  name: string;
  eyebrow: string;
  eyebrowTone: 'teal' | 'emerald';
  href: string;
  desc: string;
  hint: string;
  kind: ToolKind;
}

interface StudioItem {
  name: string;
  category: Exclude<StudioCategory, 'All'>;
  href: string;
  desc: string;
  kind: ToolKind;
}

const FEATURED_ITEMS: FeaturedItem[] = [
  {
    name: 'Unified AI Agent Hub',
    eyebrow: 'Primary Command Workspace',
    eyebrowTone: 'teal',
    href: '/agent',
    desc: 'Describe any goal once — route automatically to SEO audits, claim checks, invoice math, or document structuring with audited traces.',
    hint: '/seo · /fetch · /verify · /doc',
    kind: 'agent',
  },
  {
    name: 'Live AI Website Builder',
    eyebrow: 'Isolated HTML5 Sandbox',
    eyebrowTone: 'emerald',
    href: '/demo-preview',
    desc: 'Start with required brief details, customize logo & palette on demand, preview desktop and mobile frames, and export clean HTML.',
    hint: 'allow-scripts · Desktop / 390px',
    kind: 'builder',
  },
];

const STUDIO_ITEMS: StudioItem[] = [
  {
    name: 'Document Studio',
    category: 'Knowledge',
    href: '/tools/doc-studio',
    desc: 'Convert notes, CSVs, or images into clean PDF, Excel, Word, PowerPoint, and Markdown.',
    kind: 'docs',
  },
  {
    name: 'RAG Knowledge Sandbox',
    category: 'Knowledge',
    href: '/tools/rag-sandbox',
    desc: 'Upload FAQs and PDFs to test grounded answers with clickable source citations.',
    kind: 'rag',
  },
  {
    name: 'Claim Evidence Kit',
    category: 'Knowledge',
    href: '/tools/claim-evidence',
    desc: 'Extract verbatim checkable statements, framing signals, and verification links.',
    kind: 'evidence',
  },
  {
    name: 'AI Image Studio',
    category: 'Creative',
    href: '/tools/image-studio',
    desc: 'Generate studio ad visuals and backdrops with direct Poster Designer handoff.',
    kind: 'brand',
  },
  {
    name: 'Creative & Marketing Studio',
    category: 'Creative',
    href: '/tools/marketing-studio',
    desc: 'Design posters, Stories, and banners alongside funnels and 30-day calendars.',
    kind: 'brand',
  },
  {
    name: 'Astras Voice Studio',
    category: 'Creative',
    href: '/tools/voice-studio',
    desc: 'Transcribe audio with action items or synthesize neural MP3 narration.',
    kind: 'voice',
  },
  {
    name: 'SEO & Brand Snapshot',
    category: 'Audits',
    href: '/tools/seo-snapshot',
    desc: 'Run a 10-check technical SEO score and inspect AI assistant brand visibility.',
    kind: 'seo',
  },
  {
    name: 'URL Inspector',
    category: 'Audits',
    href: '/tools/url-inspector',
    desc: 'Extract titles, meta descriptions, heading outlines, nav links, and brand colors.',
    kind: 'brand',
  },
  {
    name: 'Invoice & Spend Auditor',
    category: 'Audits',
    href: '/tools/invoice-auditor',
    desc: 'Detect duplicate charges, price spikes, and recurring spend in your browser.',
    kind: 'invoice',
  },
  {
    name: 'Astras AI Shield (PII)',
    category: 'Audits',
    href: '/tools/pii-detector',
    desc: 'Detect and redact Aadhaar, PAN, GSTIN, UPI, phones, emails, OTPs & keys locally.',
    kind: 'evidence',
  },
  {
    name: 'DPDP Readiness Check',
    category: 'Audits',
    href: '/tools/dpdp-readiness',
    desc: 'Browser-local DPDP Rules 2025 checklist ahead of the May 13, 2027 deadline.',
    kind: 'evidence',
  },
];

const CATEGORIES: StudioCategory[] = ['All', 'Knowledge', 'Creative', 'Audits'];

function handleSpotlightMove(e: React.PointerEvent<HTMLElement>) {
  const rect = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty('--mx', `${e.clientX - rect.left}px`);
  e.currentTarget.style.setProperty('--my', `${e.clientY - rect.top}px`);
}

export function ToolsDirectoryClient() {
  const [query, setQuery] = useState('');
  const debouncedQuery = useDebounce(query, 150);
  const [category, setCategory] = useState<StudioCategory>('All');

  const filteredStudios = useMemo(() => {
    const q = debouncedQuery.trim().toLowerCase();
    return STUDIO_ITEMS.filter((item) => {
      const catOk = category === 'All' || item.category === category;
      const qOk = !q || `${item.name} ${item.desc} ${item.category}`.toLowerCase().includes(q);
      return catOk && qOk;
    });
  }, [debouncedQuery, category]);

  return (
    <div className="container-width max-w-6xl space-y-10">
      {/* Editorial Hero + Live Search */}
      <header className="flex flex-col justify-between gap-6 border-b border-[#07212B]/10 pb-8 dark:border-white/10 lg:flex-row lg:items-end">
        <div className="max-w-2xl space-y-3">
          <span className="inline-flex items-center gap-2 rounded-full border border-[#0C7C92]/20 bg-[#0C7C92]/[0.08] px-3 py-1 font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[#0A748A] dark:border-[#22D3EE]/25 dark:bg-[#22D3EE]/10 dark:text-[#67E8F9]">
            <span className="dot-live-pulse h-1.5 w-1.5 rounded-full bg-[#14B8CE] dark:bg-[#22D3EE]" />
            11 Workspaces · Free-Tier Engine
          </span>
          <h1 className="text-3xl font-bold leading-[1.06] tracking-[-0.04em] text-[#07212B] dark:text-[#ECF6F9] sm:text-[42px]">
            Precision AI tools for{' '}
            <span className="font-editorial font-normal italic text-[#0A748A] dark:text-[#22D3EE]">
              every
            </span>{' '}
            workflow
          </h1>
          <p className="text-sm leading-relaxed text-[#35505C] dark:text-[#B5CDD6] sm:text-[15px]">
            One architectural interface across chat, builders, documents, audits, and knowledge
            agents.
          </p>
        </div>

        <div className="flex w-full flex-wrap items-center gap-2.5 lg:w-auto">
          <label className="studio-panel flex flex-1 items-center gap-2 rounded-xl bg-white px-3.5 py-2.5 text-[#5A7682] focus-within:ring-2 focus-within:ring-[#0C7C92] dark:bg-[#0B232E] dark:text-[#7FA0AD] lg:w-72">
            <Search className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <input
              id="tools-search"
              name="tools-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search studios, audits, docs…"
              aria-label="Search AI studios"
              className="w-full bg-transparent text-xs text-[#07212B] placeholder-[#5A7682] outline-none dark:text-[#ECF6F9] dark:placeholder-[#7FA0AD]"
            />
          </label>
          <Link
            href="/agent"
            className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-[#07212B] px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition-all hover:-translate-y-0.5 hover:bg-[#0A748A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0C7C92] dark:bg-[#22D3EE] dark:text-[#06161D] dark:hover:bg-[#67E8F9]"
          >
            Open Agent Hub
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </header>

      {/* Row 1: Balanced 2-Column Featured Command & Build (Zero orphan column) */}
      <section aria-labelledby="featured-heading" className="space-y-3.5">
        <div className="flex items-center justify-between">
          <h2
            id="featured-heading"
            className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#5A7682] dark:text-[#7FA0AD]"
          >
            Command &amp; Build · Featured
          </h2>
          <span className="hidden text-[11px] text-[#5A7682] dark:text-[#7FA0AD] sm:inline">
            Start here
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {FEATURED_ITEMS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              onPointerMove={handleSpotlightMove}
              className="studio-panel studio-spot-card group flex flex-col justify-between gap-6 rounded-2xl bg-gradient-to-b from-white to-[#F2F7F9] p-6 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0C7C92] dark:from-[#0C2530] dark:to-[#091E27]"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-2.5">
                  <span
                    className={
                      item.eyebrowTone === 'teal'
                        ? 'inline-flex items-center gap-1.5 rounded-full bg-[#0C7C92]/10 px-2.5 py-1 text-[11px] font-medium text-[#0A748A] dark:bg-[#22D3EE]/15 dark:text-[#67E8F9]'
                        : 'inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-700 dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:text-emerald-300'
                    }
                  >
                    {item.eyebrow}
                  </span>
                  <h3 className="text-xl font-bold tracking-[-0.02em] text-[#07212B] dark:text-[#ECF6F9]">
                    {item.name}
                  </h3>
                  <p className="text-[13px] leading-relaxed text-[#35505C] dark:text-[#B5CDD6]">
                    {item.desc}
                  </p>
                </div>
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-[#07212B]/10 bg-[#EFF5F7] dark:border-white/10 dark:bg-[#123240]">
                  <StudioMark kind={item.kind} className="h-6 w-6" />
                </div>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-[#07212B]/10 bg-white px-3.5 py-2.5 text-[11px] dark:border-white/10 dark:bg-[#0B232E]">
                <span className="truncate font-mono text-[#5A7682] dark:text-[#8FB0BA]">
                  {item.hint}
                </span>
                <span className="inline-flex shrink-0 items-center gap-1 font-semibold text-[#0A748A] dark:text-[#22D3EE]">
                  Launch
                  <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                </span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Row 2+: Balanced 3×3 Specialized Studios Grid with Live Category Pills */}
      <section aria-labelledby="studios-heading" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2
            id="studios-heading"
            className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#5A7682] dark:text-[#7FA0AD]"
          >
            Specialized Studios · {filteredStudios.length} shown
          </h2>
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter">
            {CATEGORIES.map((cat) => {
              const active = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setCategory(cat)}
                  className={
                    active
                      ? 'rounded-full bg-[#07212B] px-3 py-1.5 text-[11px] font-semibold text-white shadow-sm transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0C7C92] dark:bg-[#22D3EE] dark:text-[#06161D]'
                      : 'rounded-full border border-[#07212B]/10 bg-white px-3 py-1.5 text-[11px] font-medium text-[#35505C] transition-all hover:border-[#0C7C92]/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0C7C92] dark:border-white/10 dark:bg-[#0B232E] dark:text-[#B5CDD6]'
                  }
                >
                  {cat === 'All' ? `All (${STUDIO_ITEMS.length})` : cat}
                </button>
              );
            })}
          </div>
        </div>

        {filteredStudios.length === 0 ? (
          <div className="studio-panel rounded-2xl bg-white p-10 text-center text-xs text-[#5A7682] dark:bg-[#0B232E] dark:text-[#8FB0BA]">
            No studios match &ldquo;{query}&rdquo;. Clear your search or switch to{' '}
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setCategory('All');
              }}
              className="font-semibold text-[#0A748A] underline dark:text-[#22D3EE]"
            >
              All
            </button>
            .
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {filteredStudios.map((tool, idx) => (
              <Link
                key={tool.href}
                href={tool.href}
                onPointerMove={handleSpotlightMove}
                style={{ animationDelay: `${idx * 35}ms` }}
                className="studio-panel studio-spot-card motion-enter-up group flex flex-col justify-between gap-4 rounded-2xl bg-white p-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0C7C92] dark:bg-[#0B232E]"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#07212B]/10 bg-[#F1F6F8] dark:border-white/10 dark:bg-[#123240]">
                      <StudioMark kind={tool.kind} className="h-4 w-4" />
                    </div>
                    <span className="font-mono text-[10px] font-medium uppercase tracking-[0.1em] text-[#5A7682] dark:text-[#7FA0AD]">
                      {tool.category}
                    </span>
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-[15px] font-semibold tracking-tight text-[#07212B] dark:text-[#ECF6F9]">
                      {tool.name}
                    </h3>
                    <p className="text-xs leading-relaxed text-[#35505C] dark:text-[#B5CDD6]">
                      {tool.desc}
                    </p>
                  </div>
                </div>
                <div className="flex items-center justify-between border-t border-[#07212B]/10 pt-3 text-xs font-semibold text-[#0A748A] dark:border-white/10 dark:text-[#22D3EE]">
                  <span>Open workspace</span>
                  <ArrowUpRight className="h-4 w-4 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
