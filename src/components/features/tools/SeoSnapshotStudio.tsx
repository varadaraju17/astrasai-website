'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Globe,
  Loader2,
  Search,
  Sparkles,
  XCircle,
} from 'lucide-react';
import type { BrandMentionSample, SeoSnapshotResult } from '@/lib/agent/types';
import { useAuth } from '@/components/features/auth/AuthContext';

export default function SeoSnapshotStudio() {
  const { profile } = useAuth();
  const [url, setUrl] = useState('');
  const [loadingSeo, setLoadingSeo] = useState(false);
  const [seoError, setSeoError] = useState('');
  const [seoReport, setSeoReport] = useState<SeoSnapshotResult | null>(null);

  // Opt-in AI Brand Mention Snapshot state
  const [brandName, setBrandName] = useState('');
  const [industry, setIndustry] = useState('');
  const [region, setRegion] = useState('India');
  const [consent, setConsent] = useState(false);
  const [loadingBrand, setLoadingBrand] = useState(false);
  const [brandError, setBrandError] = useState('');
  const [brandResult, setBrandResult] = useState<{
    brandName: string;
    mentionCount: number;
    sampleCount: number;
    samples: BrandMentionSample[];
    disclaimer: string;
  } | null>(null);

  const runSeoCheck = async (e: React.FormEvent) => {
    e.preventDefault();
    setSeoError('');
    setSeoReport(null);
    if (!url.trim()) return;
    setLoadingSeo(true);
    try {
      const res = await fetch('/api/tools/seo-snapshot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: url.trim() }),
      });
      const data = (await res.json().catch(() => null)) as {
        report?: SeoSnapshotResult;
        error?: string;
      } | null;
      if (!res.ok || !data?.report) {
        setSeoError(data?.error || 'Could not run SEO snapshot.');
        return;
      }
      setSeoReport(data.report);
    } catch {
      setSeoError('Network error while checking that URL.');
    } finally {
      setLoadingSeo(false);
    }
  };

  const runBrandSnapshot = async (e: React.FormEvent) => {
    e.preventDefault();
    setBrandError('');
    setBrandResult(null);
    if (!profile) {
      setBrandError('Please sign in free to run the AI Brand Mention Snapshot.');
      return;
    }
    if (!consent) {
      setBrandError('Please check the consent box before sending a query to free AI providers.');
      return;
    }
    setLoadingBrand(true);
    try {
      const res = await fetch('/api/tools/brand-snapshot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          brandName: brandName.trim(),
          industry: industry.trim(),
          region: region.trim() || 'India',
          consentFreeTierAi: true,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        brandName?: string;
        mentionCount?: number;
        sampleCount?: number;
        samples?: BrandMentionSample[];
        disclaimer?: string;
        error?: string;
      } | null;
      if (!res.ok || !data?.samples) {
        setBrandError(data?.error || 'Could not run AI brand mention snapshot.');
        return;
      }
      setBrandResult({
        brandName: data.brandName || brandName,
        mentionCount: data.mentionCount ?? 0,
        sampleCount: data.sampleCount ?? data.samples.length,
        samples: data.samples,
        disclaimer: data.disclaimer || '',
      });
    } catch {
      setBrandError('Network error while querying AI providers.');
    } finally {
      setLoadingBrand(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Model-free Technical SEO Snapshot (Value-First for guests) */}
      <section className="rounded-[26px] border border-white/[0.1] bg-[#0B101C] p-6 sm:p-8 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-emerald-300 mb-1.5">
              <CheckCircle2 className="w-3.5 h-3.5" />0 AI Tokens · Instant Technical Audit
            </span>
            <h2 className="text-2xl font-bold text-[#F5F7FB]">Technical SEO Snapshot</h2>
            <p className="text-sm text-[#94A3B8] mt-1">
              Checks title, meta description, headings, canonical, Open Graph, JSON-LD, alt text &amp;
              content depth using static HTML (zero LLM calls).
            </p>
          </div>
        </div>

        <form onSubmit={(e) => void runSeoCheck(e)} className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Globe className="w-4 h-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="url"
              required
              placeholder="https://example.com"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              className="w-full pl-10 pr-4 py-3 rounded-xl bg-[#05070E] border border-white/[0.12] text-sm text-[#F5F7FB] placeholder-[#94A3B8]/60 focus:outline-none focus:border-[#3B82F6]"
            />
          </div>
          <button
            type="submit"
            disabled={loadingSeo}
            className="aurora-btn px-6 py-3 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50 shrink-0"
          >
            {loadingSeo ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
            <span>Check SEO (Free)</span>
          </button>
        </form>

        {seoError && (
          <div
            role="alert"
            className="p-3.5 rounded-xl border border-amber-500/35 bg-amber-500/10 text-amber-200 text-xs flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{seoError}</span>
          </div>
        )}

        {seoReport && (
          <div className="space-y-5 pt-2">
            <div className="flex flex-wrap items-center justify-between gap-4 p-5 rounded-2xl border border-white/[0.08] bg-[#05070E]">
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 rounded-2xl border border-cyan-400/40 bg-cyan-500/10 flex flex-col items-center justify-center">
                  <span className="text-2xl font-bold text-cyan-300 leading-none">
                    {seoReport.totalScore}
                  </span>
                  <span className="text-[10px] font-mono text-[#94A3B8]">/ 100</span>
                </div>
                <div>
                  <p className="text-sm font-semibold text-[#F5F7FB]">
                    Grade {seoReport.grade} · {seoReport.wordCount} words
                  </p>
                  <p className="text-xs text-[#94A3B8] truncate max-w-md mt-0.5">{seoReport.url}</p>
                </div>
              </div>
              <Link
                href="/contact"
                className="text-xs font-semibold text-cyan-300 hover:text-cyan-200 inline-flex items-center gap-1"
              >
                Need us to fix these issues? <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {seoReport.checks.map((check) => (
                <div
                  key={check.id}
                  className="p-3.5 rounded-xl border border-white/[0.08] bg-[#05070E] flex items-start gap-3"
                >
                  {check.status === 'pass' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  ) : check.status === 'warn' ? (
                    <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  ) : (
                    <XCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-[#F5F7FB]">{check.label}</p>
                      <span className="text-[10px] font-mono text-[#94A3B8]">
                        {check.score}/{check.maxScore}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#94A3B8] mt-0.5 break-words">{check.detail}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Opt-in Sampled AI Brand Mention Snapshot */}
      <section className="rounded-[26px] border border-white/[0.1] bg-[#0B101C] p-6 sm:p-8 space-y-5">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-indigo-300 mb-1.5">
            <Sparkles className="w-3.5 h-3.5" />Opt-In · Free-Tier Sampled Check
          </span>
          <h2 className="text-2xl font-bold text-[#F5F7FB]">AI Brand Mention Snapshot</h2>
          <p className="text-sm text-[#94A3B8] mt-1">
            Queries a sample buyer prompt across free AI models (Gemini, Groq, OpenRouter Free).
            Results are single samples — OpenRouter&apos;s free router can vary underlying models.
          </p>
        </div>

        <form onSubmit={(e) => void runBrandSnapshot(e)} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              required
              maxLength={80}
              placeholder="Brand Name (e.g., Astras AI)"
              value={brandName}
              onChange={(e) => setBrandName(e.target.value)}
              className="px-3.5 py-2.5 rounded-xl bg-[#05070E] border border-white/[0.12] text-sm text-[#F5F7FB]"
            />
            <input
              type="text"
              required
              maxLength={80}
              placeholder="Industry (e.g., AI web agency)"
              value={industry}
              onChange={(e) => setIndustry(e.target.value)}
              className="px-3.5 py-2.5 rounded-xl bg-[#05070E] border border-white/[0.12] text-sm text-[#F5F7FB]"
            />
            <input
              type="text"
              maxLength={60}
              placeholder="Region (e.g., Bangalore, India)"
              value={region}
              onChange={(e) => setRegion(e.target.value)}
              className="px-3.5 py-2.5 rounded-xl bg-[#05070E] border border-white/[0.12] text-sm text-[#F5F7FB]"
            />
          </div>

          <label className="flex items-start gap-2.5 text-xs text-[#CBD5E1] cursor-pointer">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              className="mt-0.5 rounded border-white/20 bg-[#05070E] text-blue-500"
            />
            <span>
              I consent to sending this brand/industry prompt to free-tier AI providers (free-tier
              providers like Gemini may use prompts for product improvement). No private data entered.
            </span>
          </label>

          <button
            type="submit"
            disabled={loadingBrand}
            className="px-5 py-2.5 rounded-xl border border-indigo-400/40 bg-indigo-500/15 text-indigo-200 hover:bg-indigo-500/25 text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-50"
          >
            {loadingBrand ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Sparkles className="w-4 h-4" />
            )}
            <span>{profile ? 'Run Mention Snapshot' : 'Sign In Required for AI Snapshot'}</span>
          </button>
        </form>

        {brandError && (
          <div
            role="alert"
            className="p-3 rounded-xl border border-amber-500/35 bg-amber-500/10 text-amber-200 text-xs flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{brandError}</span>
          </div>
        )}

        {brandResult && (
          <div className="space-y-4 pt-2">
            <p className="text-sm text-[#E2E8F0]">
              Mentioned in{' '}
              <strong className="text-cyan-300">
                {brandResult.mentionCount} / {brandResult.sampleCount}
              </strong>{' '}
              sampled replies for <strong>{brandResult.brandName}</strong>.
            </p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {brandResult.samples.map((s) => (
                <div
                  key={s.provider}
                  className="p-4 rounded-xl border border-white/[0.08] bg-[#05070E] space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#F5F7FB]">{s.provider}</span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                        s.mentioned
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-white/[0.06] text-[#94A3B8]'
                      }`}
                    >
                      {s.mentioned ? 'Mentioned' : 'Not listed'}
                    </span>
                  </div>
                  <p className="text-[10px] font-mono text-[#94A3B8]">{s.modelNote}</p>
                  <p className="text-xs text-[#CBD5E1] whitespace-pre-wrap leading-relaxed">
                    {s.excerpt}
                  </p>
                </div>
              ))}
            </div>
            <p className="text-[11px] text-[#94A3B8]">{brandResult.disclaimer}</p>
          </div>
        )}
      </section>
    </div>
  );
}
