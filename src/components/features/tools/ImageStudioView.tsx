'use client';

import React, { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  ArrowRight,
  Check,
  Copy,
  Download,
  Image as ImageIcon,
  Loader2,
  RefreshCw,
  Send,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '@/components/features/auth/AuthContext';
import { StudioMark } from '@/components/ui/EnterpriseUI';
import {
  IMAGE_ASPECT_PRESETS,
  IMAGE_STARTER_PROMPTS,
  IMAGE_STYLE_PRESETS,
  PENDING_POSTER_BG_KEY,
  type ImageAspectId,
  type ImageStyleId,
} from '@/lib/marketing/imagePresets';

interface GeneratedImageItem {
  id: string;
  prompt: string;
  usedPrompt: string;
  dataUrl: string;
  aspect: ImageAspectId;
  style: ImageStyleId;
  width: number;
  height: number;
}

export default function ImageStudioView() {
  const router = useRouter();
  const { profile } = useAuth();
  const feedEndRef = useRef<HTMLDivElement | null>(null);

  const [prompt, setPrompt] = useState('');
  const [aspect, setAspect] = useState<ImageAspectId>('1:1');
  const [style, setStyle] = useState<ImageStyleId>('auto');
  const [quality, setQuality] = useState<'hd' | 'fast'>('hd');
  const [enhancePrompt, setEnhancePrompt] = useState(true);
  const [consent, setConsent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [items, setItems] = useState<GeneratedImageItem[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const generate = async (
    rawPrompt: string,
    nextAspect: ImageAspectId = aspect,
    nextStyle: ImageStyleId = style
  ) => {
    const clean = rawPrompt.trim();
    if (!clean || loading) return;
    setError('');
    if (!profile) {
      setError('Sign in to generate AI visuals. You can design unlimited posters immediately in Creative & Marketing Studio.');
      return;
    }
    if (!consent) {
      setError('Please confirm secure cloud AI processing below before generating.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/tools/image-generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: clean,
          aspect: nextAspect,
          style: nextStyle,
          quality,
          enhancePrompt,
          consent: true,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        dataUrl?: string;
        usedPrompt?: string;
        width?: number;
        height?: number;
        error?: string;
      } | null;

      if (!res.ok || !data?.dataUrl) {
        setError(data?.error || 'Could not generate that image right now. Try adjusting your prompt.');
        return;
      }

      const item: GeneratedImageItem = {
        id: crypto.randomUUID(),
        prompt: clean,
        usedPrompt: data.usedPrompt || clean,
        dataUrl: data.dataUrl,
        aspect: nextAspect,
        style: nextStyle,
        width: data.width || 1024,
        height: data.height || 1024,
      };
      setItems((prev) => [...prev, item]);
      setPrompt('');
      window.setTimeout(() => feedEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }), 80);
    } catch {
      setError('Connection error while generating image.');
    } finally {
      setLoading(false);
    }
  };

  const downloadImage = (item: GeneratedImageItem) => {
    const link = document.createElement('a');
    link.download = `astras-visual-${item.aspect.replace(':', 'x')}.jpg`;
    link.href = item.dataUrl;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const sendToPosterStudio = (item: GeneratedImageItem) => {
    try {
      window.sessionStorage.setItem(PENDING_POSTER_BG_KEY, item.dataUrl);
    } catch {
      // Ignore storage quota errors
    }
    router.push('/tools/marketing-studio');
  };

  return (
    <div className="ent-panel rounded-[28px] overflow-hidden flex flex-col min-h-[680px]">
      {/* Feed / Welcome Area (ChatGPT / Gemini visual style) */}
      <div className="flex-1 p-5 sm:p-8 space-y-8 overflow-y-auto max-h-[68vh] bg-[#070B15]/80">
        {items.length === 0 && !loading ? (
          <div className="max-w-2xl mx-auto py-10 flex flex-col items-center text-center space-y-6">
            <div className="w-16 h-16 rounded-2xl border border-white/[0.12] bg-[#050812] flex items-center justify-center shadow-xl shadow-cyan-950/30">
              <StudioMark kind="brand" className="w-9 h-9" />
            </div>
            <div className="space-y-2">
              <h2 className="text-2xl sm:text-3xl font-bold text-[#F8FAFC] tracking-tight">
                Describe the visual you want to create
              </h2>
              <p className="text-sm text-[#94A3B8] max-w-md mx-auto leading-relaxed">
                Generate studio-quality ad visuals, product photography, social backgrounds, and
                Story frames — then open any image directly inside Poster Designer.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full text-left pt-2">
              {IMAGE_STARTER_PROMPTS.map((starter) => (
                <button
                  key={starter.title}
                  type="button"
                  onClick={() => {
                    setAspect(starter.aspect);
                    setStyle(starter.style);
                    setPrompt(starter.prompt);
                  }}
                  className="p-4 rounded-2xl border border-white/[0.09] bg-[#0B1120] hover:border-cyan-400/45 transition-colors space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#F8FAFC]">{starter.title}</span>
                    <span className="text-[10px] font-mono text-cyan-300">{starter.aspect}</span>
                  </div>
                  <p className="text-[11px] text-[#94A3B8] line-clamp-2 leading-relaxed">
                    {starter.prompt}
                  </p>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="max-w-3xl mx-auto space-y-8">
            {items.map((item) => (
              <div key={item.id} className="space-y-3">
                {/* User prompt bubble */}
                <div className="flex justify-end">
                  <div className="max-w-[85%] rounded-2xl rounded-tr-sm px-4 py-2.5 text-sm bg-gradient-to-r from-blue-600 to-indigo-600 text-white">
                    {item.prompt}
                  </div>
                </div>

                {/* Generated image card */}
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-xl border border-white/[0.1] bg-[#050812] flex items-center justify-center shrink-0 mt-0.5">
                    <ImageIcon className="w-4 h-4 text-cyan-300" />
                  </div>
                  <div className="flex-1 min-w-0 rounded-2xl border border-white/[0.1] bg-[#0B1120] p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-[#94A3B8]">
                      <span className="text-cyan-300 font-semibold uppercase tracking-[0.08em]">
                        {IMAGE_STYLE_PRESETS.find((s) => s.id === item.style)?.label || item.style} ·{' '}
                        {item.aspect} · {item.width}×{item.height}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard.writeText(item.usedPrompt);
                            setCopiedId(item.id);
                            window.setTimeout(() => setCopiedId((prev) => (prev === item.id ? null : prev)), 1500);
                          }}
                          className="p-1.5 rounded-lg border border-white/[0.08] text-[#94A3B8] hover:text-white"
                          title="Copy art-directed prompt"
                        >
                          {copiedId === item.id ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => void generate(item.prompt, item.aspect, item.style)}
                          className="p-1.5 rounded-lg border border-white/[0.08] text-[#94A3B8] hover:text-white"
                          title="Regenerate"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#050812] flex justify-center">
                      <img
                        src={item.dataUrl}
                        alt={item.prompt}
                        className="max-h-[480px] w-auto h-auto object-contain"
                      />
                    </div>

                    {item.usedPrompt !== item.prompt && (
                      <p className="text-[11px] text-[#94A3B8] leading-relaxed">
                        <span className="text-[#CBD5E1] font-medium">Enhanced direction:</span>{' '}
                        {item.usedPrompt}
                      </p>
                    )}

                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => downloadImage(item)}
                        className="px-3.5 py-2 rounded-xl border border-white/[0.12] bg-[#050812] hover:border-cyan-400/40 text-xs font-semibold text-[#E2E8F0] inline-flex items-center gap-1.5"
                      >
                        <Download className="w-3.5 h-3.5 text-cyan-300" />
                        Download Image
                      </button>
                      <button
                        type="button"
                        onClick={() => sendToPosterStudio(item)}
                        className="aurora-btn px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        Turn Into Poster / Ad
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}

            {loading && (
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-xl border border-white/[0.1] bg-[#050812] flex items-center justify-center shrink-0">
                  <Loader2 className="w-4 h-4 text-cyan-300 animate-spin" />
                </div>
                <div className="flex-1 rounded-2xl border border-white/[0.08] bg-[#0B1120] p-6 flex items-center gap-3 text-sm text-[#CBD5E1]">
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-cyan-500/20 to-indigo-500/20 animate-pulse" />
                  <span>Generating your visual in {aspect}…</span>
                </div>
              </div>
            )}
            <div ref={feedEndRef} />
          </div>
        )}
      </div>

      {/* Bottom-Docked Composer */}
      <div className="border-t border-white/[0.08] bg-[#050812]/95 p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Aspect Ratio Pills */}
          <div className="flex flex-wrap gap-1.5">
            {IMAGE_ASPECT_PRESETS.map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => setAspect(a.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors ${
                  aspect === a.id
                    ? 'border-cyan-400/50 bg-cyan-500/15 text-cyan-200'
                    : 'border-white/[0.08] bg-[#0B1120] text-[#94A3B8] hover:text-white'
                }`}
              >
                {a.id} · {a.useCase}
              </button>
            ))}
          </div>

          {/* Style Dropdown + Quality + Auto-Enhance */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-white/[0.08] bg-[#0B1120] p-0.5 text-[10px] font-semibold">
              <button
                type="button"
                onClick={() => setQuality('hd')}
                className={`px-2 py-0.5 rounded-md transition-colors ${
                  quality === 'hd' ? 'bg-cyan-500/20 text-cyan-200' : 'text-[#94A3B8] hover:text-white'
                }`}
              >
                HD Studio
              </button>
              <button
                type="button"
                onClick={() => setQuality('fast')}
                className={`px-2 py-0.5 rounded-md transition-colors ${
                  quality === 'fast' ? 'bg-white/[0.1] text-white' : 'text-[#94A3B8] hover:text-white'
                }`}
              >
                Fast
              </button>
            </div>
            <select
              value={style}
              aria-label="Visual style"
              onChange={(e) => setStyle(e.target.value as ImageStyleId)}
              className="ent-input px-2.5 py-1 rounded-lg text-[11px] text-[#F8FAFC]"
            >
              {IMAGE_STYLE_PRESETS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setEnhancePrompt((v) => !v)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border inline-flex items-center gap-1 transition-colors ${
                enhancePrompt
                  ? 'border-indigo-400/45 bg-indigo-500/15 text-indigo-200'
                  : 'border-white/[0.08] bg-[#0B1120] text-[#94A3B8]'
              }`}
            >
              <Sparkles className="w-3 h-3" />
              Auto-Enhance
            </button>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="p-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 text-amber-200 text-xs flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void generate(prompt);
          }}
          className="flex gap-2.5"
        >
          <input
            type="text"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Describe an image, product scene, ad backdrop, or Instagram visual..."
            className="ent-input flex-1 px-4 py-3 rounded-xl text-sm text-[#F8FAFC] placeholder-[#94A3B8]/60"
          />
          <button
            type="submit"
            disabled={loading || !prompt.trim()}
            className="aurora-btn px-5 py-3 rounded-xl text-sm font-semibold inline-flex items-center gap-1.5 disabled:opacity-45 shrink-0"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            Generate
          </button>
        </form>

        <label className="flex items-center gap-2 text-[11px] text-[#94A3B8] cursor-pointer">
          <input
            type="checkbox"
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
            className="rounded border-white/20 bg-[#0B101C] text-blue-500"
          />
          <span>I agree to secure cloud AI processing to generate images from my prompt.</span>
        </label>
      </div>
    </div>
  );
}
