'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowRight,
  Check,
  Copy,
  Globe,
  Heading,
  Loader2,
  Navigation,
  Palette,
  Search,
} from 'lucide-react';
import type { ReferenceSummary } from '@/types';
import { WindowChrome } from '@/components/ui/EnterpriseUI';

export default function UrlInspectorView() {
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [summary, setSummary] = useState<ReferenceSummary | null>(null);
  const [copiedHex, setCopiedHex] = useState('');

  const handleInspect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!url.trim()) return;
    setError('');
    setSummary(null);
    setLoading(true);
    try {
      const res = await fetch('/api/tools/url-inspector', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: url.trim() }),
      });
      const data = (await res.json().catch(() => null)) as {
        summary?: ReferenceSummary;
        error?: string;
      } | null;
      if (!res.ok || !data?.summary) {
        setError(data?.error || 'Could not inspect that URL.');
        return;
      }
      setSummary(data.summary);
    } catch {
      setError('Connection error while inspecting that URL.');
    } finally {
      setLoading(false);
    }
  };

  const isLikelySpa =
    Boolean(summary) &&
    summary!.headings.length === 0 &&
    summary!.navItems.length === 0 &&
    (!summary!.bodyExcerpt || summary!.bodyExcerpt.length < 200);

  const copyColor = async (hex: string) => {
    setError('');
    try {
      await navigator.clipboard.writeText(hex);
      setCopiedHex(hex);
      window.setTimeout(() => setCopiedHex(''), 1500);
    } catch {
      setError(`Could not copy ${hex} to clipboard.`);
    }
  };

  return (
    <div className="space-y-6">
      <WindowChrome title="Page Snapshot Inspector" subtitle="Public HTML extraction" badge="Live">
        <form onSubmit={(e) => void handleInspect(e)} className="p-6 space-y-4 bg-white">
          <p className="text-sm text-[#475569]">
            Extract any public website&apos;s title, meta description, heading hierarchy, navigation
            structure, color palette, and main copy in seconds.
          </p>
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Globe className="w-4 h-4 text-[#475569] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="url"
                required
                placeholder="https://astrasai.in"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                className="ent-input w-full pl-10 pr-4 py-3 rounded-xl text-sm text-[#0F172A] placeholder-slate-500/60"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="px-5 py-2.5 rounded-lg bg-[#07212B] hover:bg-[#0A3140] text-white text-sm font-medium inline-flex items-center justify-center gap-2 disabled:opacity-45 shrink-0 transition-colors"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Search className="w-4 h-4" />
              )}
              {loading ? 'Inspecting…' : 'Inspect URL'}
            </button>
          </div>
          {error && (
            <div
              role="alert"
              className="p-3 rounded-xl border border-amber-200 bg-amber-50 text-amber-800 text-xs flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
        </form>
      </WindowChrome>

      {summary && (
        <div className="space-y-5">
          {isLikelySpa && (
            <div className="p-4 rounded-2xl border border-cyan-200 bg-cyan-50 text-cyan-900 dark:border-[#22D3EE]/35 dark:bg-[#22D3EE]/10 dark:text-[#CBEBF2] text-xs flex items-start gap-2.5 leading-relaxed">
              <AlertCircle className="w-4 h-4 text-cyan-700 dark:text-[#67E8F9] shrink-0 mt-0.5" />
              <span>
                <strong className="text-[#0F172A] dark:text-[#ECF6F9]">
                  JavaScript-rendered site detected:
                </strong>{' '}
                this page loads its headings and navigation dynamically in the browser rather than
                in raw HTML. Metadata and detected brand colors were captured above, while dynamic
                sections aren&apos;t visible to lightweight static crawlers (a useful SEO insight
                too — search bots can struggle with client-only shells).
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Main Summary */}
            <div className="lg:col-span-7 space-y-5">
              <section className="rounded-xl border border-[#07212B]/10 bg-white p-5 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-cyan-700">
                    Search &amp; Identity Preview
                  </p>
                  <Link
                    href={`/demo-preview?ref=${encodeURIComponent(summary.url || url.trim())}`}
                    className="text-xs font-semibold text-cyan-700 hover:text-[#0F172A] inline-flex items-center gap-1 shrink-0"
                  >
                    Open in Builder <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
                <div className="p-4 rounded-xl ent-well space-y-1.5 dark:bg-[#0F2D3A] dark:border-white/10">
                  <p className="text-[11px] font-mono text-emerald-700 dark:text-emerald-300 truncate">
                    {summary.url}
                  </p>
                  <h2 className="text-lg font-bold text-[#0F172A] dark:text-[#ECF6F9] leading-snug">
                    {summary.title || 'Untitled Page'}
                  </h2>
                  <p className="text-xs text-[#334155] dark:text-[#B4CED7] leading-relaxed">
                    {summary.metaDescription || 'No meta description detected on this page.'}
                  </p>
                </div>
              </section>

              <section className="rounded-xl border border-[#07212B]/10 bg-white p-5 space-y-3">
                <h3 className="text-sm font-bold text-[#0F172A] flex items-center gap-2">
                  <Heading className="w-4 h-4 text-sky-700" />
                  Heading Outline ({summary.headings.length})
                </h3>
                {summary.headings.length === 0 ? (
                  <p className="text-xs text-[#475569]">No headings extracted.</p>
                ) : (
                  <ul className="space-y-1.5">
                    {summary.headings.map((h, i) => (
                      <li
                        key={`${h}-${i}`}
                        className="px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 text-xs text-[#1E293B] flex items-center gap-2.5"
                      >
                        <span className="text-[10px] font-mono text-[#475569] w-5">
                          {String(i + 1).padStart(2, '0')}
                        </span>
                        <span>{h}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>

            {/* Side Metadata */}
            <div className="lg:col-span-5 space-y-5">
              <section className="rounded-xl border border-[#07212B]/10 bg-white p-5 space-y-3">
                <h3 className="text-sm font-bold text-[#0F172A] flex items-center gap-2">
                  <Palette className="w-4 h-4 text-amber-700" />
                  Detected Color Palette
                </h3>
                {summary.colorHints.length === 0 ? (
                  <p className="text-xs text-[#475569]">No inline hex colors detected.</p>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    {summary.colorHints.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => void copyColor(hex)}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:border-cyan-200 text-xs font-mono text-[#1E293B] transition-colors"
                      >
                        <span className="flex items-center gap-2">
                          <span
                            className="w-4 h-4 rounded-md border border-slate-300 shrink-0"
                            style={{ backgroundColor: hex }}
                          />
                          {hex}
                        </span>
                        {copiedHex === hex ? (
                          <Check className="w-3 h-3 text-emerald-700" />
                        ) : (
                          <Copy className="w-3 h-3 text-[#475569]" />
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </section>

              <section className="rounded-xl border border-[#07212B]/10 bg-white p-5 space-y-3">
                <h3 className="text-sm font-bold text-[#0F172A] flex items-center gap-2">
                  <Navigation className="w-4 h-4 text-cyan-700" />
                  Navigation Links ({summary.navItems.length})
                </h3>
                {summary.navItems.length === 0 ? (
                  <p className="text-xs text-[#475569]">No navigation bar items detected.</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {summary.navItems.map((nav) => (
                      <span
                        key={nav}
                        className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 text-xs text-[#334155]"
                      >
                        {nav}
                      </span>
                    ))}
                  </div>
                )}
              </section>

              {summary.bodyExcerpt && (
                <section className="rounded-xl border border-[#07212B]/10 bg-white p-5 space-y-2">
                  <h3 className="text-sm font-bold text-[#0F172A]">Content Excerpt</h3>
                  <p className="text-xs text-[#475569] leading-relaxed max-h-48 overflow-y-auto pr-1">
                    {summary.bodyExcerpt}
                  </p>
                </section>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
