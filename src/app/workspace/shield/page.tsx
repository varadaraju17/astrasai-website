import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Lock, ShieldCheck } from 'lucide-react';
import { BreadcrumbJsonLd } from '@/components/seo/JsonLd';
import { SHIELD_DETECTOR_VERSION } from '@/lib/shield';
import { generatePageMetadata } from '@/lib/seo/pageSeo';

export const metadata: Metadata = generatePageMetadata({
  title: 'Astras AI Shield — Privacy Overview',
  description:
    'Overview of Astras AI Shield DPDP-aligned local detection, egress protection coverage, and current capabilities.',
  pathname: '/workspace/shield',
});

export default function WorkspaceShieldPage() {
  return (
    <div className="canvas-teal grid-blueprint min-h-[85vh] px-5 pb-20 pt-24 dark:bg-[#06161D]">
      <BreadcrumbJsonLd
        items={[
          { name: 'Home', href: '/' },
          { name: 'Workspace', href: '/workspace' },
          { name: 'Astras AI Shield', href: '/workspace/shield' },
        ]}
      />
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="rounded-2xl border border-slate-200 bg-white dark:border-white/10 dark:bg-[#0B232E] p-6 space-y-3">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:text-emerald-200 text-xs font-mono font-semibold">
            <ShieldCheck className="w-3.5 h-3.5" />
            Shield Core v{SHIELD_DETECTOR_VERSION} · DPDP-Aligned Engineering
          </span>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#07212B] dark:text-[#ECF6F9] tracking-tight">
            Astras AI Shield
          </h1>
          <p className="text-sm text-[#475569] dark:text-[#B4CED7] max-w-2xl leading-relaxed">
            Deterministic, zero-LLM privacy protection enforcing local redaction before prompts,
            retrieved context, and API calls leave Astras AI. Built for Indian identifiers across
            English, Hinglish, Hindi, Kannada, and Kanglish.
          </p>
          <p className="text-[11px] text-amber-800 dark:text-amber-300 inline-flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 shrink-0" />
            Privacy engineering tooling only — not statutory certification or a registered Consent
            Manager.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-2xl border border-slate-200 bg-white dark:border-white/10 dark:bg-[#0B232E] p-5">
            <p className="text-[11px] font-mono uppercase tracking-[0.1em] text-slate-500 dark:text-[#8FB0BC]">
              Outbound Transport Gate
            </p>
            <p className="text-2xl font-bold text-emerald-700 dark:text-emerald-300 mt-1">
              17 / 17
            </p>
            <p className="text-xs text-[#475569] dark:text-[#9CBCC7] mt-1">
              TS &amp; Python AI provider files verified by check-egress.mjs
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white dark:border-white/10 dark:bg-[#0B232E] p-5">
            <p className="text-[11px] font-mono uppercase tracking-[0.1em] text-slate-500 dark:text-[#8FB0BC]">
              Core Token Cost
            </p>
            <p className="text-2xl font-bold text-[#0C7C92] dark:text-[#67E8F9] mt-1">0 Tokens</p>
            <p className="text-xs text-[#475569] dark:text-[#9CBCC7] mt-1">
              Pure local checksums, regex &amp; Indic Unicode normalizer
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white dark:border-white/10 dark:bg-[#0B232E] p-5">
            <p className="text-[11px] font-mono uppercase tracking-[0.1em] text-slate-500 dark:text-[#8FB0BC]">
              DPDP Phase 3 Deadline
            </p>
            <p className="text-2xl font-bold text-[#07212B] dark:text-[#ECF6F9] mt-1">
              May 13, 2027
            </p>
            <p className="text-xs text-[#475569] dark:text-[#9CBCC7] mt-1">
              Full Data Fiduciary duties (Rules 3, 6, 7, 8, 14)
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          <Link
            href="/tools/pii-detector"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#07212B] text-white dark:bg-[#22D3EE] dark:text-[#06161D] text-sm font-semibold"
          >
            Open Local PII Playground <ArrowRight className="w-4 h-4" />
          </Link>
          <Link
            href="/tools/dpdp-readiness"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-slate-200 bg-white text-[#07212B] dark:border-white/15 dark:bg-[#0B232E] dark:text-[#ECF6F9] text-sm font-semibold"
          >
            DPDP Readiness Check
          </Link>
          <Link
            href="/workspace/shield/governance"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-slate-200 bg-white text-[#07212B] dark:border-white/15 dark:bg-[#0B232E] dark:text-[#ECF6F9] text-sm font-semibold"
          >
            Governance Console
          </Link>
          <Link
            href="/workspace/security"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-slate-200 bg-white text-[#07212B] dark:border-white/15 dark:bg-[#0B232E] dark:text-[#ECF6F9] text-sm font-semibold"
          >
            Security Lab
          </Link>
        </div>
      </div>
    </div>
  );
}
