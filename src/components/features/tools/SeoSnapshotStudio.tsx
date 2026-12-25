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

/** Safe inline bold parser (no dangerouslySetInnerHTML, zero XSS risk). */
function renderBoldSegments(text: string): React.ReactNode[] {
  const segments = text.split(/(\*\*[^*]+\*\*)/g);
  return segments.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="text-[#F5F7FB] font-semibold">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function FormattedExcerpt({ text }: { text: string }) {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  return (
    <div className="space-y-2 text-xs text-[#CBD5E1] leading-relaxed">
      {lines.map((line, i) => {
        const bulletMatch = line.match(/^(?:[*•-]|\d+\.)\s+(.*)$/);
        if (bulletMatch) {
          return (
            <div key={i} className="flex items-start gap-2">
              <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-cyan-400/80 shrink-0" />
              <p>{renderBoldSegments(bulletMatch[1])}</p>
            </div>
          );
        }
        return <p key={i}>{renderBoldSegments(line)}</p>;
      })}
    </div>
  );
}

function ScoreRing({ score }: { score: number }) {
  const radius = 32;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (Math.max(0, Math.min(100, score)) / 100) * circumference;
  const color = score >= 80 ? '#34D399' : score >= 55 ? '#FBBF24' : '#FB7185';

  return (
    <div className="relative w-20 h-20 flex items-center justify-center shrink-0">
      <svg className="w-20 h-20 -rotate-90" viewBox="0 0 80 80" aria-hidden="true">
        <circle cx="40" cy="40" r={radius} stroke="rgba(255,255,255,0.08)" strokeWidth="6" fill="none" />
        <circle
          cx="40"
          cy="40"
          r={radius}
          stroke={color}
          strokeWidth="6"
          strokeLinecap="round"
          fill="none"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-xl font-bold text-[#F5F7FB] leading-none">{score}</span>
        <span className="text-[10px] font-mono text-[#94A3B8]">/ 100</span>
      </div>
    </div>
  );
}

export default function SeoSnapshotStudio() {
  const { profile } = useAuth();
  const [url, setUrl] = useState('');
  const [loadingSeo, setLoadingSeo] = useState(false);
  const [seoError, setSeoError] = useState('');
  const [seoReport, setSeoReport] = useState<SeoSnapshotResult | null>(null);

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
        setSeoError(data?.error || 'Could not audit that URL.');
        return;
      }
      setSeoReport(data.report);
    } catch {
      setSeoError('Network error while auditing that URL.');
    } finally {
      setLoadingSeo(false);
    }
  };

  const runBrandSnapshot = async (e: React.FormEvent) => {
    e.preventDefault();
    setBrandError('');
    setBrandResult(null);
    if (!profile) {
      setBrandError('Sign in to your Astras AI account to run the AI Brand Mention Snapshot.');
      return;
    }
    if (!consent) {
      setBrandError('Please confirm AI provider consent before running the visibility check.');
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
        setBrandError(data?.error || 'Could not run AI visibility check right now.');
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
      setBrandError('Network error while querying AI assistants.');
    } finally {
      setLoadingBrand(false);
    }
  };

  const passCount = seoReport?.checks.filter((c) => c.status === 'pass').length ?? 0;
  const warnCount = seoReport?.checks.filter((c) => c.status === 'warn').length ?? 0;
  const failCount = seoReport?.checks.filter((c) => c.status === 'fail').length ?? 0;

  return (
    <div className="space-y-8">
      {/* Technical SEO Snapshot */}
      <section className="rounded-[26px] border border-white/[0.1] bg-[#0B101C] p-6 sm:p-8 space-y-6 shadow-[0_24px_80px_rgba(0,0,0,0.45)]">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-emerald-300 mb-1.5">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Instant Technical Audit
          </span>
          <h2 className="text-2xl font-bold text-[#F5F7FB]">Technical SEO Snapshot</h2>
          <p className="text-sm text-[#94A3B8] mt-1">
            Inspects title tags, meta descriptions, heading hierarchy, canonicals, Open Graph,
            structured data, image alt coverage, and content depth.
          </p>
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
            <span>{loadingSeo ? 'Auditing…' : 'Run Audit'}</span>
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
                <ScoreRing score={seoReport.totalScore} />
                <div className="space-y-1">
                  <p className="text-base font-bold text-[#F5F7FB]">
                    Grade {seoReport.grade} · {seoReport.wordCount.toLocaleString()} words
                  </p>
                  <p className="text-xs text-[#94A3B8] truncate max-w-md">{seoReport.url}</p>
                  <div className="flex flex-wrap gap-2 pt-1 text-[11px] font-semibold">
                    <span className="text-emerald-300">{passCount} Passed</span>
                    {warnCount > 0 && <span className="text-amber-300">{warnCount} Warnings</span>}
                    {failCount > 0 && <span className="text-rose-300">{failCount} Critical</span>}
                  </div>
                </div>
              </div>
              <Link
                href="/contact"
                className="px-4 py-2 rounded-xl border border-cyan-400/35 bg-cyan-500/10 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/20 inline-flex items-center gap-1.5"
              >
                Get an optimization plan <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {seoReport.checks.map((check) => {
                const pct = check.maxScore > 0 ? Math.round((check.score / check.maxScore) * 100) : 0;
                const barColor =
                  check.status === 'pass'
                    ? 'bg-emerald-400'
                    : check.status === 'warn'
                      ? 'bg-amber-400'
                      : 'bg-rose-400';
                return (
                  <div
                    key={check.id}
                    className="p-4 rounded-xl border border-white/[0.08] bg-[#05070E] space-y-2"
                  >
                    <div className="flex items-start gap-2.5">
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
                    <div className="h-1 rounded-full bg-white/[0.06] overflow-hidden">
                      <div className={`h-full rounded-full ${barColor}`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* AI Brand Mention Snapshot */}
      <section className="rounded-[26px] border border-white/[0.1] bg-[#0B101C] p-6 sm:p-8 space-y-5">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-indigo-300 mb-1.5">
            <Sparkles className="w-3.5 h-3.5" />
            AI Visibility Intelligence
          </span>
          <h2 className="text-2xl font-bold text-[#F5F7FB]">AI Brand Mention Snapshot</h2>
          <p className="text-sm text-[#94A3B8] mt-1">
            See how leading AI assistants respond to buyer-intent prompts in your market. Results
            reflect live single-turn samples and may vary across runs.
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
              className="px-3.5 py-2.5 rounded-xl bg-[#05070E] border border-white/[0.12] text-sm text-[#F5F7FB] placeholder-[#94A3B8]/60 focus:outline-none focus:border-[#3B82F6]"
            />
            <input
              type="text"
              required
              maxLength={80}
              placeholder="Category (e.g., AI web agency)"
              value={industry}
              onChange={(e) => setIndustry(e.target.value)}
              className="px-3.5 py-2.5 rounded-xl bg-[#05070E] border border-white/[0.12] text-sm text-[#F5F7FB] placeholder-[#94A3B8]/60 focus:outline-none focus:border-[#3B82F6]"
            />
            <input
              type="text"
              maxLength={60}
              placeholder="Region (e.g., India)"
              value={region}
              onChange={(e) => setRegion(e.target.value)}
              className="px-3.5 py-2.5 rounded-xl bg-[#05070E] border border-white/[0.12] text-sm text-[#F5F7FB] placeholder-[#94A3B8]/60 focus:outline-none focus:border-[#3B82F6]"
            />
          </div>

          <label className="flex items-start gap-2.5 p-3 rounded-xl border border-white/[0.08] bg-[#05070E] text-[11px] text-[#CBD5E1] cursor-pointer leading-relaxed">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              className="mt-0.5 rounded border-white/20 bg-[#0B101C] text-blue-500"
            />
            <span>
              I agree to send this brand prompt to external AI providers (Google Gemini, Groq,
              OpenRouter). Standard provider terms apply — avoid entering confidential data.
            </span>
          </label>

          <button
            type="submit"
            disabled={loadingBrand}
            className="px-5 py-2.5 rounded-xl border border-indigo-400/40 bg-indigo-500/15 text-indigo-100 hover:bg-indigo-500/25 text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-50"
          >
            {loadingBrand ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Sparkles className="w-4 h-4" />
            )}
            <span>{profile ? 'Check Brand Mentions' : 'Sign In to Check Visibility'}</span>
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
            <div className="flex flex-wrap items-center justify-between gap-2 p-4 rounded-xl border border-white/[0.08] bg-[#05070E]">
              <p className="text-sm text-[#E2E8F0]">
                <strong className="text-[#F5F7FB]">{brandResult.brandName}</strong> appeared in{' '}
                <strong className="text-cyan-300">
                  {brandResult.mentionCount} of {brandResult.sampleCount}
                </strong>{' '}
                sampled AI responses.
              </p>
            </div>
            <div
              className={`grid grid-cols-1 gap-4 ${
                brandResult.samples.length === 2 ? 'md:grid-cols-2' : 'md:grid-cols-3'
              }`}
            >
              {brandResult.samples.map((s) => (
                <div
                  key={s.provider}
                  className="p-5 rounded-2xl border border-white/[0.08] bg-[#05070E] space-y-3"
                >
                  <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-white/[0.06]">
                    <div>
                      <span className="text-sm font-semibold text-[#F5F7FB] block">
                        {s.provider.replace(/\s+Free$/i, '')}
                      </span>
                      <span className="text-[10px] font-mono text-[#94A3B8]">{s.modelNote}</span>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-full text-[10px] font-semibold shrink-0 ${
                        s.mentioned
                          ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                          : 'bg-white/[0.06] text-[#94A3B8] border border-white/[0.08]'
                      }`}
                    >
                      {s.mentioned ? 'Mentioned' : 'Not listed'}
                    </span>
                  </div>
                  <FormattedExcerpt text={s.excerpt} />
                </div>
              ))}
            </div>
            {brandResult.disclaimer && (
              <p className="text-[11px] text-[#94A3B8]">{brandResult.disclaimer}</p>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
