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
import { AuthStatusNotice } from '@/components/ui/WorkspaceSurface';

/** Safe inline bold parser (no dangerouslySetInnerHTML, zero XSS risk). */
function renderBoldSegments(text: string): React.ReactNode[] {
  const segments = text.split(/(\*\*[^*]+\*\*)/g);
  return segments.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="text-[#0F172A] font-semibold">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function FormattedExcerpt({ text, twoColumn = false }: { text: string; twoColumn?: boolean }) {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const bulletLines = lines.filter((line) => /^(?:[*•-]|\d+\.)\s+/.test(line));
  const useGrid = twoColumn && bulletLines.length >= 4;

  if (useGrid) {
    const intro = lines.filter((line) => !/^(?:[*•-]|\d+\.)\s+/.test(line));
    return (
      <div className="space-y-3 text-xs text-[#334155] dark:text-[#B5CDD6] leading-relaxed">
        {intro.map((line, i) => (
          <p key={`intro-${i}`}>{renderBoldSegments(line)}</p>
        ))}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {bulletLines.map((line, i) => {
            const content = line.replace(/^(?:[*•-]|\d+\.)\s+/, '');
            return (
              <div
                key={`b-${i}`}
                className="flex items-start gap-2.5 rounded-xl border border-[#07212B]/10 bg-white p-3 dark:border-white/10 dark:bg-[#0B232E]"
              >
                <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[#0C7C92] dark:bg-[#22D3EE] shrink-0" />
                <p>{renderBoldSegments(content)}</p>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2 text-xs text-[#334155] dark:text-[#B5CDD6] leading-relaxed">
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
        <circle cx="40" cy="40" r={radius} stroke="#E2E8F0" strokeWidth="6" fill="none" />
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
        <span className="text-xl font-bold text-[#0F172A] leading-none">{score}</span>
        <span className="text-[10px] font-mono text-[#475569]">/ 100</span>
      </div>
    </div>
  );
}

export default function SeoSnapshotStudio() {
  const { profile, loading: authLoading } = useAuth();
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
      <AuthStatusNotice
        loading={authLoading}
        signedIn={Boolean(profile)}
        nextHref="/tools/seo-snapshot"
        description="Technical SEO is free for everyone; sign in for AI Brand Visibility checks."
      />
      {/* Technical SEO Snapshot */}
      <section className="rounded-xl border border-[#07212B]/10 bg-white p-5 sm:p-6 space-y-5">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-emerald-700 mb-1.5">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Instant Technical Audit
          </span>
          <h2 className="text-2xl font-bold text-[#0F172A]">Technical SEO Snapshot</h2>
          <p className="text-sm text-[#475569] mt-1">
            Inspects title tags, meta descriptions, heading hierarchy, canonicals, Open Graph,
            structured data, image alt coverage, and content depth.
          </p>
        </div>

        <form onSubmit={(e) => void runSeoCheck(e)} className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Globe className="w-4 h-4 text-[#475569] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="url"
              required
              placeholder="https://example.com"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              className="w-full pl-10 pr-4 py-3 rounded-xl bg-slate-50 border border-slate-200 text-sm text-[#0F172A] placeholder-slate-500/60 focus:outline-none focus:border-[#3B82F6]"
            />
          </div>
          <button
            type="submit"
            disabled={loadingSeo}
            className="px-5 py-2.5 rounded-lg bg-[#07212B] hover:bg-[#0A3140] text-white text-sm font-medium inline-flex items-center justify-center gap-2 disabled:opacity-45 shrink-0 transition-colors"
          >
            {loadingSeo ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Search className="w-4 h-4" />
            )}
            <span>{loadingSeo ? 'Auditing…' : 'Run Audit'}</span>
          </button>
        </form>

        {seoError && (
          <div
            role="alert"
            className="p-3.5 rounded-xl border border-amber-200 bg-amber-50 text-amber-800 text-xs flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{seoError}</span>
          </div>
        )}

        {seoReport && (
          <div className="space-y-5 pt-2">
            <div className="flex flex-wrap items-center justify-between gap-4 p-5 rounded-2xl border border-slate-200 bg-slate-50">
              <div className="flex items-center gap-4">
                <ScoreRing score={seoReport.totalScore} />
                <div className="space-y-1">
                  <p className="text-base font-bold text-[#0F172A]">
                    Grade {seoReport.grade} · {seoReport.wordCount.toLocaleString()} words
                  </p>
                  <p className="text-xs text-[#475569] truncate max-w-md">{seoReport.url}</p>
                  <div className="flex flex-wrap gap-2 pt-1 text-[11px] font-semibold">
                    <span className="text-emerald-700">{passCount} Passed</span>
                    {warnCount > 0 && <span className="text-amber-700">{warnCount} Warnings</span>}
                    {failCount > 0 && <span className="text-rose-700">{failCount} Critical</span>}
                  </div>
                </div>
              </div>
              <Link
                href="/contact"
                className="px-4 py-2 rounded-xl border border-cyan-200 bg-cyan-50 text-xs font-semibold text-cyan-800 hover:bg-cyan-50 inline-flex items-center gap-1.5"
              >
                Get an optimization plan <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {seoReport.checks.map((check) => {
                const pct =
                  check.maxScore > 0 ? Math.round((check.score / check.maxScore) * 100) : 0;
                const barColor =
                  check.status === 'pass'
                    ? 'bg-emerald-400'
                    : check.status === 'warn'
                      ? 'bg-amber-400'
                      : 'bg-rose-400';
                return (
                  <div
                    key={check.id}
                    className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-2"
                  >
                    <div className="flex items-start gap-2.5">
                      {check.status === 'pass' ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      ) : check.status === 'warn' ? (
                        <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      ) : (
                        <XCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-semibold text-[#0F172A]">{check.label}</p>
                          <span className="text-[10px] font-mono text-[#475569]">
                            {check.score}/{check.maxScore}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#475569] mt-0.5 break-words">
                          {check.detail}
                        </p>
                      </div>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-200/80 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${barColor}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* AI Brand Mention Snapshot */}
      <section
        id="brand-snapshot"
        className="rounded-xl border border-[#07212B]/10 bg-white p-5 sm:p-6 space-y-4 scroll-mt-20"
      >
        <div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-sky-700 mb-1.5">
            <Sparkles className="w-3.5 h-3.5" />
            AI Visibility Intelligence
          </span>
          <h2 className="text-2xl font-bold text-[#0F172A]">AI Brand Mention Snapshot</h2>
          <p className="text-sm text-[#475569] mt-1">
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
              className="px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-[#0F172A] placeholder-slate-500/60 focus:outline-none focus:border-[#3B82F6]"
            />
            <input
              type="text"
              required
              maxLength={80}
              placeholder="Category (e.g., AI web agency)"
              value={industry}
              onChange={(e) => setIndustry(e.target.value)}
              className="px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-[#0F172A] placeholder-slate-500/60 focus:outline-none focus:border-[#3B82F6]"
            />
            <input
              type="text"
              maxLength={60}
              placeholder="Region (e.g., India)"
              value={region}
              onChange={(e) => setRegion(e.target.value)}
              className="px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-[#0F172A] placeholder-slate-500/60 focus:outline-none focus:border-[#3B82F6]"
            />
          </div>

          <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50 text-[11px] text-[#334155] cursor-pointer leading-relaxed">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              className="mt-0.5 rounded border-slate-300 bg-white text-blue-500"
            />
            <span>
              I agree to secure cloud AI processing for this brand visibility check. Avoid entering
              confidential data.
            </span>
          </label>

          <button
            type="submit"
            disabled={loadingBrand}
            className="px-5 py-2.5 rounded-xl border border-sky-200 bg-sky-50 text-sky-700 hover:bg-sky-100 text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-50"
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
            className="p-3 rounded-xl border border-amber-200 bg-amber-50 text-amber-800 text-xs flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{brandError}</span>
          </div>
        )}

        {brandResult && (
          <div className="space-y-4 pt-2">
            <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl border border-slate-200 bg-slate-50 dark:border-white/10 dark:bg-[#0F2D3A]">
              <p className="text-sm text-[#1E293B] dark:text-[#ECF6F9]">
                <strong className="text-[#0F172A] dark:text-white">{brandResult.brandName}</strong>{' '}
                appeared in{' '}
                <strong className="font-mono text-[#0C7C92] dark:text-[#22D3EE]">
                  {brandResult.mentionCount} of {brandResult.sampleCount}
                </strong>{' '}
                sampled AI {brandResult.sampleCount === 1 ? 'response' : 'responses'}.
              </p>
              <span
                className={`px-2.5 py-1 rounded-full font-mono text-[11px] font-semibold ${
                  brandResult.mentionCount > 0
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-200 dark:border-emerald-400/30'
                    : 'bg-white text-[#475569] border border-slate-200 dark:bg-[#0B232E] dark:text-[#B5CDD6] dark:border-white/15'
                }`}
              >
                {brandResult.mentionCount > 0 ? 'Visible' : 'Not mentioned'}
              </span>
            </div>
            <div
              className={`grid grid-cols-1 gap-4 ${
                brandResult.samples.length === 1
                  ? 'grid-cols-1'
                  : brandResult.samples.length === 2
                    ? 'md:grid-cols-2'
                    : 'md:grid-cols-3'
              }`}
            >
              {brandResult.samples.map((s) => (
                <div
                  key={s.provider}
                  className="p-5 rounded-2xl border border-slate-200 bg-slate-50 dark:border-white/10 dark:bg-[#0F2D3A] space-y-3.5"
                >
                  <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-200 dark:border-white/10">
                    <div>
                      <span className="text-sm font-semibold text-[#0F172A] dark:text-[#ECF6F9] block">
                        {s.provider.replace(/\s+Free$/i, '')}
                      </span>
                      <span className="text-[10px] font-mono text-[#475569] dark:text-[#8FB0BA]">
                        {s.modelNote}
                      </span>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-full text-[10px] font-semibold shrink-0 ${
                        s.mentioned
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-200 dark:border-emerald-400/30'
                          : 'bg-white text-[#475569] border border-slate-200 dark:bg-[#0B232E] dark:text-[#B5CDD6] dark:border-white/15'
                      }`}
                    >
                      {s.mentioned ? 'Mentioned' : 'Not listed'}
                    </span>
                  </div>
                  <FormattedExcerpt text={s.excerpt} twoColumn={brandResult.samples.length === 1} />
                </div>
              ))}
            </div>
            {brandResult.disclaimer && (
              <p className="text-[11px] text-[#475569] dark:text-[#8FB0BA]">
                {brandResult.disclaimer}
              </p>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
