'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Download, Image as ImageIcon, Loader2, Sparkles, Trash2, Upload } from 'lucide-react';
import { useAuth } from '@/components/features/auth/AuthContext';
import { renderPosterCanvas } from '@/lib/marketing/posterRenderer';
import { PENDING_POSTER_BG_KEY } from '@/lib/marketing/imagePresets';
import { POSTER_SIZES, POSTER_THEMES, type PosterSizeId } from '@/lib/marketing/schemas';

export interface PosterSeedInput {
  brandName: string;
  badge: string;
  headline: string;
  subheadline: string;
  cta: string;
  footer?: string;
}

interface PosterDesignerPanelProps {
  seed?: PosterSeedInput | null;
}

export default function PosterDesignerPanel({ seed }: PosterDesignerPanelProps) {
  const { profile } = useAuth();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const bgInputRef = useRef<HTMLInputElement | null>(null);
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  const [sizeId, setSizeId] = useState<PosterSizeId>('insta_square');
  const [themeId, setThemeId] = useState<string>(POSTER_THEMES[0].id);
  const [brandName, setBrandName] = useState(seed?.brandName || 'Astras AI');
  const [badge, setBadge] = useState(seed?.badge || 'NEW LAUNCH');
  const [headline, setHeadline] = useState(seed?.headline || 'Turn Visitors Into Qualified Leads');
  const [subheadline, setSubheadline] = useState(
    seed?.subheadline ||
      'AI-powered websites, instant chat agents, and automated workflows built for growth.'
  );
  const [cta, setCta] = useState(seed?.cta || 'Book Free Demo');
  const [footer, setFooter] = useState(seed?.footer || 'astrasai.in');
  const [customAccent, setCustomAccent] = useState('');

  const [bgImage, setBgImage] = useState<HTMLImageElement | null>(null);
  const [logoImage, setLogoImage] = useState<HTMLImageElement | null>(null);
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiConsent, setAiConsent] = useState(false);
  const [generatingBg, setGeneratingBg] = useState(false);
  const [status, setStatus] = useState('');

  // Pick up generated background handed off from /tools/image-studio
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let pending: string | null = null;
    try {
      pending = window.sessionStorage.getItem(PENDING_POSTER_BG_KEY);
      if (pending) window.sessionStorage.removeItem(PENDING_POSTER_BG_KEY);
    } catch {
      return;
    }
    if (!pending) return;
    const img = new window.Image();
    img.onload = () => setBgImage(img);
    img.src = pending;
  }, []);

  const size = POSTER_SIZES.find((s) => s.id === sizeId) ?? POSTER_SIZES[0];
  const theme = POSTER_THEMES.find((t) => t.id === themeId) ?? POSTER_THEMES[0];

  useEffect(() => {
    if (!canvasRef.current) return;
    renderPosterCanvas(canvasRef.current, {
      size,
      theme,
      brandName,
      badge,
      headline,
      subheadline,
      cta,
      footer,
      customAccent: /^#[0-9a-fA-F]{6}$/.test(customAccent) ? customAccent : undefined,
      bgImage,
      logoImage,
    });
  }, [
    size,
    theme,
    brandName,
    badge,
    headline,
    subheadline,
    cta,
    footer,
    customAccent,
    bgImage,
    logoImage,
  ]);

  const loadImageFile = (file: File | undefined, target: 'bg' | 'logo') => {
    if (!file) return;
    if (file.size > 4_000_000) {
      setStatus('Please upload an image smaller than 4 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new window.Image();
      img.onload = () => {
        if (target === 'bg') setBgImage(img);
        else setLogoImage(img);
        setStatus('');
      };
      img.src = typeof reader.result === 'string' ? reader.result : '';
    };
    reader.readAsDataURL(file);
  };

  const handleGenerateBg = async () => {
    if (!aiPrompt.trim() || generatingBg) return;
    setStatus('');
    if (!profile) {
      setStatus(
        'Sign in to generate AI backgrounds. Styled themes and photo uploads work right away.'
      );
      return;
    }
    if (!aiConsent) {
      setStatus('Confirm processing consent to generate an AI background.');
      return;
    }
    setGeneratingBg(true);
    try {
      const res = await fetch('/api/tools/image-generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: aiPrompt.trim(), consent: true }),
      });
      const data = (await res.json().catch(() => null)) as {
        dataUrl?: string;
        error?: string;
      } | null;
      if (!res.ok || !data?.dataUrl) {
        setStatus(data?.error || 'Could not generate a background image right now.');
        return;
      }
      const img = new window.Image();
      img.onload = () => setBgImage(img);
      img.src = data.dataUrl;
      setStatus('AI background applied!');
    } catch {
      setStatus('Network error while generating background image.');
    } finally {
      setGeneratingBg(false);
    }
  };

  const handleDownload = () => {
    if (!canvasRef.current) return;
    const link = document.createElement('a');
    link.download = `${(brandName || 'astras').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${size.id}.png`;
    link.href = canvasRef.current.toDataURL('image/png');
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Controls */}
      <div className="lg:col-span-5 rounded-xl border border-[#07212B]/10 bg-white p-5 space-y-4">
        <div>
          <h2 className="text-xl font-bold text-[#0F172A]">Poster &amp; Ad Designer</h2>
          <p className="text-xs text-[#475569] mt-0.5">
            Create Instagram posts, feed ads, Stories, and web banners instantly in your browser.
          </p>
        </div>

        {/* Size Presets */}
        <div className="grid grid-cols-2 gap-2">
          {POSTER_SIZES.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => setSizeId(preset.id)}
              className={`px-3 py-2 rounded-xl border text-left transition-colors ${
                sizeId === preset.id
                  ? 'border-cyan-400/60 bg-cyan-50 text-cyan-900 dark:border-[#22D3EE] dark:bg-[#22D3EE]/15 dark:text-[#ECF6F9]'
                  : 'border-slate-200 bg-slate-50 text-[#334155] hover:border-slate-300 dark:border-white/10 dark:bg-[#0F2D3A] dark:text-[#B4CED7] dark:hover:border-white/20'
              }`}
            >
              <p className="text-xs font-semibold">{preset.label}</p>
              <p
                className={`text-[10px] font-mono ${
                  sizeId === preset.id
                    ? 'text-cyan-700 dark:text-[#67E8F9]'
                    : 'text-[#475569] dark:text-[#8FB0BC]'
                }`}
              >
                {preset.ratio} · {preset.width}×{preset.height}
              </p>
            </button>
          ))}
        </div>

        {/* Themes */}
        <div className="space-y-1.5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#475569]">
            Style Theme
          </p>
          <div className="flex flex-wrap gap-1.5">
            {POSTER_THEMES.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setThemeId(t.id);
                  setCustomAccent('');
                }}
                className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1.5 ${
                  themeId === t.id
                    ? 'border-cyan-400/60 bg-cyan-50 text-cyan-900 dark:border-[#22D3EE] dark:bg-[#22D3EE]/15 dark:text-[#67E8F9]'
                    : 'border-slate-200 bg-slate-50 text-[#475569] hover:text-[#0F172A] dark:border-white/10 dark:bg-[#0F2D3A] dark:text-[#B4CED7] dark:hover:text-[#ECF6F9]'
                }`}
              >
                <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: t.accent }} />
                {t.name}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <input
            type="text"
            value={brandName}
            onChange={(e) => setBrandName(e.target.value)}
            placeholder="Brand name"
            className="ent-input px-3 py-2 rounded-xl text-xs text-[#0F172A]"
          />
          <input
            type="text"
            value={badge}
            onChange={(e) => setBadge(e.target.value)}
            placeholder="Badge (e.g. NEW OFFER)"
            className="ent-input px-3 py-2 rounded-xl text-xs text-[#0F172A]"
          />
        </div>

        <input
          type="text"
          value={headline}
          onChange={(e) => setHeadline(e.target.value)}
          placeholder="Main headline"
          className="ent-input w-full px-3 py-2.5 rounded-xl text-sm font-semibold text-[#0F172A]"
        />

        <textarea
          rows={2}
          value={subheadline}
          onChange={(e) => setSubheadline(e.target.value)}
          placeholder="Short subheadline or offer benefit"
          className="ent-input w-full px-3 py-2 rounded-xl text-xs text-[#0F172A]"
        />

        <div className="grid grid-cols-[1fr_1fr_52px] gap-2">
          <input
            type="text"
            value={cta}
            onChange={(e) => setCta(e.target.value)}
            placeholder="CTA button"
            className="ent-input px-3 py-2 rounded-xl text-xs text-[#0F172A]"
          />
          <input
            type="text"
            value={footer}
            onChange={(e) => setFooter(e.target.value)}
            placeholder="Website / @handle"
            className="ent-input px-3 py-2 rounded-xl text-xs text-[#0F172A]"
          />
          <input
            type="color"
            aria-label="Custom accent color"
            value={customAccent || theme.accent}
            onChange={(e) => setCustomAccent(e.target.value)}
            className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50 p-1 cursor-pointer"
          />
        </div>

        {/* Uploads */}
        <input
          ref={logoInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="sr-only"
          onChange={(e) => loadImageFile(e.target.files?.[0], 'logo')}
        />
        <input
          ref={bgInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="sr-only"
          onChange={(e) => loadImageFile(e.target.files?.[0], 'bg')}
        />

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => logoInputRef.current?.click()}
            className="flex-1 py-2 px-3 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium text-[#334155] hover:border-cyan-200 inline-flex items-center justify-center gap-1.5"
          >
            <Upload className="w-3.5 h-3.5 text-cyan-700" />
            {logoImage ? 'Replace Logo' : 'Add Logo'}
          </button>
          <button
            type="button"
            onClick={() => bgInputRef.current?.click()}
            className="flex-1 py-2 px-3 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium text-[#334155] hover:border-cyan-200 inline-flex items-center justify-center gap-1.5"
          >
            <ImageIcon className="w-3.5 h-3.5 text-amber-700" />
            {bgImage ? 'Replace Photo' : 'Add Photo'}
          </button>
          {(bgImage || logoImage) && (
            <button
              type="button"
              aria-label="Clear uploaded images"
              onClick={() => {
                setBgImage(null);
                setLogoImage(null);
              }}
              className="p-2 rounded-xl border border-[#07212B]/10 bg-[#EFF5F7]/70 text-[#4F6E79] hover:text-rose-700"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Optional AI Background Visual */}
        <div className="p-3 rounded-xl border border-slate-200 bg-slate-50 space-y-2">
          <p className="text-[11px] font-semibold text-cyan-800 inline-flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5" />
            Optional AI Background Visual
          </p>
          <div className="flex gap-2">
            <input
              type="text"
              value={aiPrompt}
              onChange={(e) => setAiPrompt(e.target.value)}
              placeholder="e.g. modern minimal dental clinic interior, soft lighting"
              className="ent-input flex-1 px-3 py-1.5 rounded-lg text-xs text-[#0F172A]"
            />
            <button
              type="button"
              disabled={generatingBg || !aiPrompt.trim()}
              onClick={() => void handleGenerateBg()}
              className="px-3 py-1.5 rounded-lg bg-[#07212B] hover:bg-[#0A3140] text-xs font-medium text-white inline-flex items-center gap-1 disabled:opacity-40 shrink-0 transition-colors"
            >
              {generatingBg ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Generate'}
            </button>
          </div>
          <label className="flex items-start gap-2 text-[10px] text-[#475569] cursor-pointer">
            <input
              type="checkbox"
              checked={aiConsent}
              onChange={(e) => setAiConsent(e.target.checked)}
              className="mt-0.5 rounded border-slate-300 bg-white text-blue-500"
            />
            <span>I agree to secure cloud AI processing to generate this background image.</span>
          </label>
        </div>

        {status && (
          <p
            className={`text-xs ${
              status === 'AI background applied!' ? 'font-medium text-[#0C7C92]' : 'text-amber-800'
            }`}
          >
            {status}
          </p>
        )}

        <button
          type="button"
          onClick={handleDownload}
          className="w-full py-2.5 rounded-lg bg-[#07212B] hover:bg-[#0A3140] text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors"
        >
          <Download className="w-4 h-4" />
          Download High-Res PNG ({size.width}×{size.height})
        </button>
      </div>

      {/* Right: Live High-Res Preview */}
      <div className="lg:col-span-7 rounded-xl border border-[#07212B]/10 bg-white p-5 flex flex-col items-center justify-center gap-4 min-h-[480px]">
        <canvas
          ref={canvasRef}
          className="max-w-full max-h-[560px] w-auto h-auto rounded-xl border border-[#07212B]/10 shadow-sm"
        />
        <p className="text-[11px] font-mono text-[#475569]">
          {size.label} · {size.ratio} · Ready for Instagram, Meta Ads, Stories &amp; Web
        </p>
      </div>
    </div>
  );
}
