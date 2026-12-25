'use client';

import React, { useState } from 'react';
import {
  AlertCircle,
  Calendar,
  Download,
  Globe,
  Image as ImageIcon,
  Loader2,
  Megaphone,
  Sparkles,
  Target,
} from 'lucide-react';
import { useAuth } from '@/components/features/auth/AuthContext';
import PosterDesignerPanel, {
  type PosterSeedInput,
} from '@/components/features/tools/marketing/PosterDesignerPanel';
import type { MarketingMode, MarketingResponse } from '@/lib/marketing/schemas';
import { buildInstantMarketingKit } from '@/lib/marketing/templates';

type StudioTab = 'poster' | MarketingMode;

const TABS: Array<{ id: StudioTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'poster', label: 'Poster & Ad Designer', icon: ImageIcon },
  { id: 'campaign', label: 'Campaign Kit', icon: Megaphone },
  { id: 'funnel', label: 'Funnel Planner', icon: Target },
  { id: 'ad_copy', label: 'Ad Copy Lab', icon: Sparkles },
  { id: 'calendar', label: 'Content Calendar', icon: Calendar },
];

export default function MarketingStudioView() {
  const { profile } = useAuth();
  const [activeTab, setActiveTab] = useState<StudioTab>('poster');
  const [posterSeed, setPosterSeed] = useState<PosterSeedInput | null>(null);

  const [businessName, setBusinessName] = useState('');
  const [offer, setOffer] = useState('');
  const [audience, setAudience] = useState('Small & medium business owners');
  const [platform, setPlatform] = useState('Instagram & Meta Ads');
  const [goal, setGoal] = useState<'leads' | 'sales' | 'awareness'>('leads');
  const [days, setDays] = useState<7 | 14 | 30>(7);
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [consent, setConsent] = useState(false);

  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState<'pdf' | 'xlsx' | 'pptx' | null>(null);
  const [error, setError] = useState('');
  const [result, setResult] = useState<MarketingResponse | null>(null);

  const handleInstantKit = (mode: MarketingMode) => {
    setError('');
    if (!businessName.trim() || !offer.trim()) {
      setError('Enter your business name and main offer first.');
      return;
    }
    setResult(
      buildInstantMarketingKit({
        mode,
        businessName: businessName.trim(),
        offer: offer.trim(),
        audience: audience.trim() || 'Target customers',
        platform,
        goal,
        days,
      })
    );
  };

  const handleGenerateAi = async (mode: MarketingMode) => {
    setError('');
    if (!businessName.trim() || !offer.trim()) {
      setError('Enter your business name and main offer first.');
      return;
    }
    if (!profile) {
      setError('Sign in to generate custom AI campaigns. Instant Kit works right away.');
      return;
    }
    if (!consent) {
      setError('Confirm processing consent before generating with AI.');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/tools/marketing-run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          businessName: businessName.trim(),
          offer: offer.trim(),
          audience: audience.trim(),
          platform,
          goal,
          days,
          websiteUrl: websiteUrl.trim(),
          consent: true,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        result?: MarketingResponse;
        error?: string;
      } | null;
      if (!res.ok || !data?.result) {
        setError(data?.error || 'Could not generate that plan. Showing Instant Kit instead.');
        handleInstantKit(mode);
        return;
      }
      setResult(data.result);
    } catch {
      setError('Network error while generating your campaign.');
    } finally {
      setLoading(false);
    }
  };

  const handleExport = async (format: 'pdf' | 'xlsx' | 'pptx') => {
    if (!result || exporting) return;
    setError('');
    setExporting(format);
    try {
      const res = await fetch('/api/tools/doc-export', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          format,
          document: {
            title: result.title,
            subtitle: result.summary,
            sections: result.sections,
          },
        }),
      });
      if (!res.ok) {
        setError('Could not export that file format right now.');
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `astras-marketing-${result.mode}.${format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } finally {
      setExporting(null);
    }
  };

  const sendToPoster = (seed: { badge: string; headline: string; subheadline: string; cta: string }) => {
    setPosterSeed({
      brandName: businessName.trim() || 'Astras AI',
      badge: seed.badge,
      headline: seed.headline,
      subheadline: seed.subheadline,
      cta: seed.cta,
      footer: websiteUrl.trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, '') || 'astrasai.in',
    });
    setActiveTab('poster');
  };

  return (
    <div className="space-y-6">
      {/* Studio Tab Bar */}
      <div className="flex flex-wrap gap-2">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-2.5 rounded-xl text-xs font-semibold inline-flex items-center gap-2 border transition-colors ${
                active
                  ? 'border-cyan-400/50 bg-gradient-to-r from-blue-600/30 to-indigo-600/30 text-white'
                  : 'border-slate-900/[0.08] bg-[#F3F5FA] text-[#475569] hover:text-[#0F172A] hover:border-slate-900/[0.14]'
              }`}
            >
              <Icon className="w-3.5 h-3.5 text-cyan-700" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {activeTab === 'poster' ? (
        <PosterDesignerPanel
          key={posterSeed ? `${posterSeed.brandName}-${posterSeed.headline}` : 'default-poster'}
          seed={posterSeed}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Brief Form */}
          <section className="lg:col-span-5 ent-panel rounded-[26px] p-6 space-y-4">
            <div>
              <h2 className="text-xl font-bold text-[#0F172A]">
                {TABS.find((t) => t.id === activeTab)?.label}
              </h2>
              <p className="text-xs text-[#475569] mt-0.5">
                Build your strategy and send any hook straight to the Poster Designer in one click.
              </p>
            </div>

            <input
              type="text"
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              placeholder="Business / brand name (e.g. Aura Dental)"
              className="ent-input w-full px-3.5 py-2.5 rounded-xl text-sm text-[#0F172A]"
            />

            <textarea
              rows={3}
              value={offer}
              onChange={(e) => setOffer(e.target.value)}
              placeholder="Core product, service, or offer..."
              className="ent-input w-full px-3.5 py-2.5 rounded-xl text-xs text-[#0F172A]"
            />

            <input
              type="text"
              value={audience}
              onChange={(e) => setAudience(e.target.value)}
              placeholder="Target audience"
              className="ent-input w-full px-3.5 py-2 rounded-xl text-xs text-[#0F172A]"
            />

            <div className="grid grid-cols-2 gap-2.5">
              <select
                value={platform}
                onChange={(e) => setPlatform(e.target.value)}
                className="ent-input px-3 py-2 rounded-xl text-xs text-[#0F172A]"
              >
                <option>Instagram &amp; Meta Ads</option>
                <option>Google Search Ads</option>
                <option>LinkedIn &amp; B2B</option>
                <option>YouTube Shorts &amp; Reels</option>
                <option>WhatsApp Campaigns</option>
              </select>

              <select
                value={goal}
                onChange={(e) => setGoal(e.target.value as 'leads' | 'sales' | 'awareness')}
                className="ent-input px-3 py-2 rounded-xl text-xs text-[#0F172A]"
              >
                <option value="leads">Goal: Generate Leads</option>
                <option value="sales">Goal: Drive Sales</option>
                <option value="awareness">Goal: Brand Awareness</option>
              </select>
            </div>

            {activeTab === 'calendar' && (
              <div className="flex gap-2">
                {([7, 14, 30] as const).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDays(d)}
                    className={`flex-1 py-2 rounded-xl text-xs font-semibold border ${
                      days === d
                        ? 'border-cyan-400/50 bg-cyan-500/15 text-cyan-700'
                        : 'border-slate-900/[0.08] bg-[#F8FAFC] text-[#475569]'
                    }`}
                  >
                    {d} Days
                  </button>
                ))}
              </div>
            )}

            <div className="relative">
              <Globe className="w-3.5 h-3.5 text-[#475569] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="url"
                value={websiteUrl}
                onChange={(e) => setWebsiteUrl(e.target.value)}
                placeholder="Optional website URL for brand context"
                className="ent-input w-full pl-8 pr-3 py-2 rounded-xl text-xs text-[#0F172A]"
              />
            </div>

            <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-900/[0.08] bg-[#F8FAFC] text-[11px] text-[#334155] cursor-pointer">
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
                className="mt-0.5 rounded border-slate-900/[0.14] bg-[#F3F5FA] text-blue-500"
              />
              <span>I agree to secure cloud AI processing for generating this marketing plan.</span>
            </label>

            {error && (
              <div
                role="alert"
                className="p-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 text-amber-700 text-xs flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <div className="flex gap-2.5">
              <button
                type="button"
                disabled={loading}
                onClick={() => void handleGenerateAi(activeTab)}
                className="aurora-btn flex-1 py-3 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-45"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                Generate with AI
              </button>
              <button
                type="button"
                onClick={() => handleInstantKit(activeTab)}
                className="px-4 py-3 rounded-xl border border-slate-900/[0.1] bg-[#F3F5FA] text-xs font-semibold text-[#334155] hover:text-[#0F172A]"
              >
                Instant Kit
              </button>
            </div>
          </section>

          {/* Results */}
          <div className="lg:col-span-7 ent-panel rounded-[26px] p-6 space-y-5 min-h-[520px]">
            {!result ? (
              <div className="h-full py-20 flex flex-col items-center justify-center text-center space-y-3">
                <Megaphone className="w-10 h-10 text-cyan-700" />
                <h3 className="text-base font-bold text-[#0F172A]">Your campaign plan appears here</h3>
                <p className="text-xs text-[#475569] max-w-sm">
                  Fill in your business &amp; offer on the left to build campaigns, funnels, ad
                  copy, or 7–30 day content calendars — then export to PDF, Excel, or PowerPoint.
                </p>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-900/[0.08]">
                  <div>
                    <h3 className="text-lg font-bold text-[#0F172A]">{result.title}</h3>
                    <p className="text-xs text-[#475569] mt-0.5">{result.summary}</p>
                  </div>
                  <div className="flex gap-1.5 shrink-0">
                    {(['pdf', 'xlsx', 'pptx'] as const).map((fmt) => (
                      <button
                        key={fmt}
                        type="button"
                        disabled={exporting !== null}
                        onClick={() => void handleExport(fmt)}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-900/[0.1] bg-[#F8FAFC] text-[10px] font-semibold uppercase text-[#334155] hover:text-[#0F172A] inline-flex items-center gap-1"
                      >
                        {exporting === fmt ? <Loader2 className="w-3 h-3 animate-spin" /> : <Download className="w-3 h-3 text-cyan-700" />}
                        {fmt}
                      </button>
                    ))}
                  </div>
                </div>

                {/* One-click Poster Bridges */}
                {result.posterSeeds?.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-cyan-700">
                      Turn Into Ready-to-Post Posters
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      {result.posterSeeds.slice(0, 3).map((seed, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => sendToPoster(seed)}
                          className="text-left p-3 rounded-xl border border-slate-900/[0.1] bg-[#F8FAFC] hover:border-cyan-400/50 space-y-1 transition-colors"
                        >
                          <p className="text-[9px] font-mono uppercase text-cyan-700">{seed.badge}</p>
                          <p className="text-xs font-bold text-[#0F172A] line-clamp-2">{seed.headline}</p>
                          <p className="text-[10px] text-indigo-700 font-semibold pt-1">
                            Open in Poster Designer →
                          </p>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {result.sections.map((sec, idx) => (
                  <div key={idx} className="space-y-2.5">
                    <h4 className="text-sm font-bold text-[#0F172A]">{sec.heading}</h4>
                    {sec.paragraphs.map((p, pi) => (
                      <p key={pi} className="text-xs text-[#334155] leading-relaxed">
                        {p}
                      </p>
                    ))}
                    {sec.bullets.length > 0 && (
                      <ul className="space-y-1 text-xs text-[#334155] list-disc pl-5">
                        {sec.bullets.map((b, bi) => (
                          <li key={bi}>{b}</li>
                        ))}
                      </ul>
                    )}
                    {sec.table && sec.table.rows.length > 0 && (
                      <div className="overflow-x-auto rounded-xl border border-slate-900/[0.08]">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-[#F8FAFC] text-[#475569]">
                            <tr>
                              {sec.table.headers.map((h, hi) => (
                                <th key={hi} className="px-3 py-2 font-semibold whitespace-nowrap">
                                  {h}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-900/[0.08] text-[#334155]">
                            {sec.table.rows.map((row, ri) => (
                              <tr key={ri}>
                                {row.map((cell, ci) => (
                                  <td key={ci} className="px-3 py-2 align-top">
                                    {cell}
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                ))}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
