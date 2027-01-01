'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  Globe,
  HelpCircle,
  Loader2,
  Search,
  ShieldAlert,
  X,
} from 'lucide-react';
import {
  exportWebsiteScanMarkdown,
  type DpdpWebsiteScanResult,
  type WebsiteCheckStatus,
} from '@/lib/shield/dpdpWebsiteScan';

interface DpdpWebsiteScannerProps {
  currentAnswers: Readonly<Record<string, boolean>>;
  onApplySuggestions: (suggestions: Record<string, boolean>) => void;
}

type FilterMode = 'all' | WebsiteCheckStatus;

const STATUS_META: Record<
  WebsiteCheckStatus,
  { label: string; badgeClass: string; icon: React.ReactNode }
> = {
  signal_found: {
    label: 'Signal found',
    badgeClass:
      'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:text-emerald-200',
    icon: <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-300 shrink-0" />,
  },
  warning: {
    label: 'Needs review',
    badgeClass:
      'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-400/30 dark:bg-amber-500/15 dark:text-amber-200',
    icon: <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-300 shrink-0" />,
  },
  manual: {
    label: 'Manual check',
    badgeClass:
      'border-cyan-200 bg-cyan-50 text-cyan-800 dark:border-cyan-400/30 dark:bg-cyan-500/15 dark:text-[#67E8F9]',
    icon: <HelpCircle className="w-4 h-4 text-cyan-700 dark:text-[#67E8F9] shrink-0" />,
  },
};

export default function DpdpWebsiteScanner({
  currentAnswers,
  onApplySuggestions,
}: DpdpWebsiteScannerProps) {
  const [urlInput, setUrlInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<DpdpWebsiteScanResult | null>(null);
  const [filter, setFilter] = useState<FilterMode>('all');
  const [statusMessage, setStatusMessage] = useState('');

  const runScan = async (rawUrl: string) => {
    const trimmed = rawUrl.trim();
    if (!trimmed) {
      setError('Enter a public website URL to scan.');
      return;
    }

    setLoading(true);
    setError(null);
    setFilter('all');
    setStatusMessage('Scanning website and checking same-origin privacy notice.');

    try {
      const res = await fetch('/api/tools/dpdp-scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: trimmed }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        result?: DpdpWebsiteScanResult;
        error?: string;
      };
      if (!res.ok || !data.result) {
        setResult(null);
        const msg = data.error || 'Could not scan that website right now.';
        setError(msg);
        setStatusMessage(`Scan failed: ${msg}`);
        return;
      }
      setResult(data.result);
      setStatusMessage(
        `Scan complete for ${data.result.finalUrl}: ${data.result.counts.signalFound} signals found, ${data.result.counts.warning} need review, ${data.result.counts.manual} require manual verification.`
      );
    } catch {
      setResult(null);
      setError('Network error while scanning. Please try again.');
      setStatusMessage('Scan failed due to a network error.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    void runScan(urlInput);
  };

  const handleClear = () => {
    setUrlInput('');
    setResult(null);
    setError(null);
    setFilter('all');
    setStatusMessage('Scanner cleared.');
  };

  const handleDownloadReport = () => {
    if (!result) return;
    const md = exportWebsiteScanMarkdown(result);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const objectUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = objectUrl;
    a.download = 'dpdp-website-signal-scan.md';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(objectUrl);
  };

  const suggestionEntries = useMemo(
    () => (result ? Object.entries(result.suggestedAnswers) : []),
    [result]
  );
  const allSuggestionsApplied =
    suggestionEntries.length > 0 &&
    suggestionEntries.every(([id, val]) => Boolean(currentAnswers[id]) === val);

  const visibleChecks = useMemo(() => {
    if (!result) return [];
    if (filter === 'all') return result.checks;
    return result.checks.filter((c) => c.status === filter);
  }, [result, filter]);

  return (
    <section
      aria-label="Automated Website URL Signal Check"
      className="rounded-2xl border border-slate-200 bg-white dark:border-white/10 dark:bg-[#0B232E] p-5 space-y-4"
    >
      <p className="sr-only" aria-live="polite">
        {statusMessage}
      </p>

      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-mono font-semibold uppercase tracking-[0.08em] text-cyan-700 dark:text-[#67E8F9]">
            <Globe className="w-3.5 h-3.5" />
            Automated Website Signal Check
          </div>
          <p className="text-xs text-[#475569] dark:text-[#9CBCC7]">
            Inspects public HTML, 6 security headers, linked same-origin privacy notice, Indian
            language switchers, consent/CMP banners, third-party trackers, and leaked PII/secrets.
          </p>
        </div>
        <span className="text-[10px] font-mono px-2 py-0.5 rounded-full border border-slate-200 bg-slate-50 text-slate-600 dark:border-white/10 dark:bg-[#071A23] dark:text-[#9CBCC7]">
          SSRF-safe · Read-only
        </span>
      </div>

      <div className="space-y-2">
        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2.5">
          <label htmlFor="dpdp-scan-url" className="sr-only">
            Website URL to check for DPDP signals
          </label>
          <div className="relative flex-1 min-w-0">
            <input
              id="dpdp-scan-url"
              name="url"
              type="text"
              inputMode="url"
              autoComplete="url"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="https://example.com"
              disabled={loading}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-3.5 pr-9 py-2.5 text-sm text-[#07212B] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-600/30 focus:border-cyan-600 dark:border-white/15 dark:bg-[#071A23] dark:text-[#ECF6F9] dark:placeholder:text-[#7FA0AD] dark:focus:ring-[#22D3EE]/30"
            />
            {(urlInput || result) && !loading && (
              <button
                type="button"
                onClick={handleClear}
                aria-label="Clear URL and scan results"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-slate-400 hover:text-slate-700 dark:text-[#7FA0AD] dark:hover:text-[#ECF6F9]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0C7C92] hover:bg-[#096477] disabled:opacity-60 text-white dark:bg-[#22D3EE] dark:hover:bg-[#38DCF3] dark:text-[#06161D] px-5 py-2.5 text-sm font-semibold transition-colors shrink-0"
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Search className="w-4 h-4" />
            )}
            {loading ? 'Scanning…' : 'Scan Website'}
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-[#8FB0BC]">
          <span>Try:</span>
          <button
            type="button"
            disabled={loading}
            onClick={() => {
              const sample = 'https://astrasai.in';
              setUrlInput(sample);
              void runScan(sample);
            }}
            className="font-mono px-2 py-0.5 rounded-full border border-slate-200 bg-slate-50 hover:border-cyan-500 hover:text-cyan-800 dark:border-white/15 dark:bg-[#071A23] dark:hover:border-[#22D3EE] dark:hover:text-[#67E8F9] transition-colors disabled:opacity-60"
          >
            astrasai.in
          </button>
          <span className="text-slate-400 dark:text-[#6B8C99]">
            · Fetches homepage + 1 same-origin privacy page max
          </span>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800 dark:border-rose-400/30 dark:bg-rose-500/15 dark:text-rose-200 flex items-center gap-2"
        >
          <ShieldAlert className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {result && (
        <div className="space-y-4 pt-3 border-t border-slate-200/80 dark:border-white/10">
          {/* Result Header & Summary */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 space-y-0.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#07212B] dark:text-[#ECF6F9] truncate">
                <span className="truncate">{result.finalUrl}</span>
                <a
                  href={result.finalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Open scanned website in new tab"
                  className="text-cyan-700 dark:text-[#67E8F9] hover:opacity-80 shrink-0"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
              <p className="text-[11px] font-mono text-slate-500 dark:text-[#8FB0BC]">
                HTTP {result.statusCode}
                {typeof result.durationMs === 'number' ? ` · ${result.durationMs} ms` : ''} ·{' '}
                {result.counts.signalFound} found · {result.counts.warning} review ·{' '}
                {result.counts.manual} manual
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {suggestionEntries.length > 0 && (
                <button
                  type="button"
                  disabled={allSuggestionsApplied}
                  onClick={() => {
                    onApplySuggestions(result.suggestedAnswers);
                    setStatusMessage(
                      `Applied ${suggestionEntries.length} suggested control checks to the checklist.`
                    );
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white dark:bg-emerald-400 dark:hover:bg-emerald-300 dark:text-[#06161D] px-3.5 py-2 text-xs font-semibold transition-colors"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {allSuggestionsApplied
                    ? 'Applied to Checklist'
                    : `Apply ${suggestionEntries.length} Suggestion${suggestionEntries.length === 1 ? '' : 's'}`}
                </button>
              )}
              <button
                type="button"
                onClick={handleDownloadReport}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-[#07212B] dark:border-white/15 dark:bg-[#071A23] dark:hover:bg-[#0E2936] dark:text-[#ECF6F9] px-3.5 py-2 text-xs font-semibold transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                Export Scan (.md)
              </button>
            </div>
          </div>

          {result.isJsRendered && (
            <div className="rounded-xl border border-cyan-200 bg-cyan-50/70 px-3.5 py-2.5 text-xs text-cyan-900 dark:border-cyan-400/30 dark:bg-cyan-500/10 dark:text-[#B8EDF5]">
              <strong>JavaScript-rendered site detected:</strong> Raw HTML contained limited body
              text, so dynamic consent banners or client-rendered notices are marked{' '}
              <strong>Manual check</strong> rather than failed.
            </div>
          )}

          {/* Filter Pills */}
          <div
            className="flex flex-wrap items-center gap-2"
            role="group"
            aria-label="Filter scan results"
          >
            {(
              [
                ['all', `All (${result.checks.length})`],
                ['warning', `Needs review (${result.counts.warning})`],
                ['manual', `Manual (${result.counts.manual})`],
                ['signal_found', `Found (${result.counts.signalFound})`],
              ] as const
            ).map(([key, label]) => {
              const active = filter === key;
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setFilter(key)}
                  className={`text-[11px] font-mono px-2.5 py-1 rounded-full border transition-colors ${
                    active
                      ? 'border-cyan-700 bg-cyan-700 text-white dark:border-[#22D3EE] dark:bg-[#22D3EE] dark:text-[#06161D] font-semibold'
                      : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-cyan-500 dark:border-white/10 dark:bg-[#071A23] dark:text-[#9CBCC7] dark:hover:border-[#22D3EE]/60'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          {/* Individual Check Cards */}
          {visibleChecks.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-[#8FB0BC] py-3 text-center">
              No checks match this filter.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {visibleChecks.map((check) => {
                const meta = STATUS_META[check.status];
                return (
                  <article
                    key={check.id}
                    className="rounded-xl border border-slate-200/90 bg-slate-50/60 dark:border-white/10 dark:bg-[#071A23]/80 p-3.5 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2 min-w-0">
                        <span className="mt-0.5">{meta.icon}</span>
                        <div className="min-w-0">
                          <p className="text-[10px] font-mono uppercase tracking-[0.08em] text-cyan-700 dark:text-[#67E8F9]">
                            {check.rule}
                          </p>
                          <h3 className="text-xs font-semibold text-[#07212B] dark:text-[#ECF6F9]">
                            {check.title}
                          </h3>
                        </div>
                      </div>
                      <span
                        className={`text-[10px] font-mono px-2 py-0.5 rounded-full border shrink-0 ${meta.badgeClass}`}
                      >
                        {meta.label}
                      </span>
                    </div>
                    <p className="text-xs text-[#475569] dark:text-[#9CBCC7]">{check.summary}</p>
                    {check.evidence.length > 0 && (
                      <ul className="space-y-1 pt-1 border-t border-slate-200/70 dark:border-white/10">
                        {check.evidence.map((line, i) => (
                          <li
                            key={`${check.id}-ev-${i}`}
                            className="text-[11px] font-mono text-slate-600 dark:text-[#8FB0BC] break-words"
                          >
                            • {line}
                          </li>
                        ))}
                      </ul>
                    )}
                  </article>
                );
              })}
            </div>
          )}

          {/* Transparent Limitations */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/80 dark:border-white/10 dark:bg-[#071A23]/60 p-3.5 space-y-1.5">
            <p className="text-[11px] font-mono font-semibold uppercase tracking-[0.08em] text-slate-600 dark:text-[#9CBCC7]">
              Not verifiable from outside (keep manual)
            </p>
            <ul className="space-y-1 text-xs text-[#475569] dark:text-[#9CBCC7]">
              {result.notExternallyVerifiable.map((item, idx) => (
                <li key={idx}>• {item}</li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </section>
  );
}
