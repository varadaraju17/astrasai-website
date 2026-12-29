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
import { AuthStatusNotice } from '@/components/ui/WorkspaceSurface';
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
  const { profile, loading: authLoading } = useAuth();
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
  const [copyFailedId, setCopyFailedId] = useState<string | null>(null);

  const handleCopyPrompt = async (item: GeneratedImageItem) => {
    try {
      await navigator.clipboard.writeText(item.usedPrompt);
      setCopyFailedId(null);
      setCopiedId(item.id);
      window.setTimeout(() => setCopiedId((prev) => (prev === item.id ? null : prev)), 1500);
    } catch {
      setCopiedId(null);
      setCopyFailedId(item.id);
      window.setTimeout(() => setCopyFailedId((prev) => (prev === item.id ? null : prev)), 2000);
    }
  };

  const generate = async (
    rawPrompt: string,
    nextAspect: ImageAspectId = aspect,
    nextStyle: ImageStyleId = style
  ) => {
    const clean = rawPrompt.trim();
    if (!clean || loading) return;
    setError('');
    if (!profile) {
      setError(
        'Sign in to generate AI visuals. You can design unlimited posters immediately in Creative & Marketing Studio.'
      );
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
        setError(
          data?.error || 'Could not generate that image right now. Try adjusting your prompt.'
        );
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
      window.setTimeout(
        () => feedEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }),
        80
      );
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
    <div className="h-full min-h-0 flex-1 rounded-xl border border-[#07212B]/10 bg-white overflow-hidden flex flex-col">
      {/* Feed / Welcome Area */}
      <div className="flex-1 min-h-0 p-5 sm:p-8 space-y-6 overflow-y-auto bg-white dark:bg-[#0B222C]">
        <div className="max-w-2xl mx-auto">
          <AuthStatusNotice
            loading={authLoading}
            signedIn={Boolean(profile)}
            nextHref="/tools/image-studio"
            description="Sign in to generate studio images."
          />
        </div>
        {items.length === 0 && !loading ? (
          <div className="max-w-2xl mx-auto py-6 sm:py-10 flex flex-col items-center text-center space-y-5">
            <div className="w-12 h-12 rounded-xl border border-[#07212B]/10 bg-[#EFF5F7]/70 flex items-center justify-center">
              <StudioMark kind="brand" className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-xl sm:text-2xl font-semibold text-[#07212B] dark:text-[#ECF6F9] tracking-[-0.02em]">
                Describe the visual you want to create
              </h2>
              <p className="text-sm text-[#4F6E79] dark:text-[#B5CDD6] max-w-md mx-auto leading-relaxed">
                Generate studio-quality ad visuals, product photography, social backgrounds, and
                Story frames — then open any image directly inside Poster Designer.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full text-left pt-1">
              {IMAGE_STARTER_PROMPTS.map((starter) => (
                <button
                  key={starter.title}
                  type="button"
                  onClick={() => {
                    setAspect(starter.aspect);
                    setStyle(starter.style);
                    setPrompt(starter.prompt);
                  }}
                  className="p-3.5 rounded-xl border border-[#07212B]/10 bg-[#EFF5F7]/70 hover:bg-white hover:border-[#0C7C92]/45 transition-colors space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#07212B]">{starter.title}</span>
                    <span className="text-[10px] font-mono text-[#4F6E79]">{starter.aspect}</span>
                  </div>
                  <p className="text-[11px] text-[#4F6E79] line-clamp-2 leading-relaxed">
                    {starter.prompt}
                  </p>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="max-w-3xl mx-auto space-y-6">
            {items.map((item) => (
              <div key={item.id} className="space-y-3">
                {/* User prompt bubble */}
                <div className="flex justify-end">
                  <div className="max-w-[85%] rounded-2xl rounded-tr-sm px-4 py-2.5 text-sm bg-[#07212B] text-white">
                    {item.prompt}
                  </div>
                </div>

                {/* Generated image card */}
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-lg border border-[#07212B]/10 bg-[#EFF5F7]/70 flex items-center justify-center shrink-0 mt-0.5">
                    <ImageIcon className="w-4 h-4 text-[#385763]" />
                  </div>
                  <div className="flex-1 min-w-0 rounded-xl border border-[#07212B]/10 bg-[#EFF5F7]/70 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-[#4F6E79]">
                      <span className="text-[#31525E] font-semibold uppercase tracking-[0.08em]">
                        {IMAGE_STYLE_PRESETS.find((s) => s.id === item.style)?.label || item.style}{' '}
                        · {item.aspect} · {item.width}×{item.height}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleCopyPrompt(item)}
                          className="p-1.5 rounded-lg border border-[#07212B]/10 bg-white text-[#4F6E79] hover:text-[#07212B] transition-colors inline-flex items-center gap-1"
                          title="Copy art-directed prompt"
                        >
                          {copiedId === item.id ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                          ) : copyFailedId === item.id ? (
                            <span className="text-[10px] font-medium text-rose-700 px-0.5">
                              Copy failed
                            </span>
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => void generate(item.prompt, item.aspect, item.style)}
                          className="p-1.5 rounded-lg border border-[#07212B]/10 bg-white text-[#4F6E79] hover:text-[#07212B] transition-colors"
                          title="Regenerate"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="overflow-hidden rounded-lg border border-[#07212B]/10 bg-white flex justify-center">
                      <img
                        src={item.dataUrl}
                        alt={item.prompt}
                        className="max-h-[420px] w-auto h-auto object-contain"
                      />
                    </div>

                    {item.usedPrompt !== item.prompt && (
                      <p className="text-[11px] text-[#4F6E79] leading-relaxed">
                        <span className="text-[#31525E] font-medium">Enhanced direction:</span>{' '}
                        {item.usedPrompt}
                      </p>
                    )}

                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => downloadImage(item)}
                        className="px-3.5 py-2 rounded-lg border border-[#07212B]/10 bg-white hover:border-[#0C7C92]/45 text-xs font-medium text-[#07212B] inline-flex items-center gap-1.5 transition-colors"
                      >
                        <Download className="w-3.5 h-3.5 text-[#385763]" />
                        Download Image
                      </button>
                      <button
                        type="button"
                        onClick={() => sendToPosterStudio(item)}
                        className="px-3.5 py-2 rounded-lg bg-[#07212B] hover:bg-[#0A3140] text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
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
                <div className="w-8 h-8 rounded-lg border border-[#07212B]/10 bg-[#EFF5F7]/70 flex items-center justify-center shrink-0">
                  <Loader2 className="w-4 h-4 text-[#31525E] animate-spin" />
                </div>
                <div className="flex-1 rounded-xl border border-[#07212B]/10 bg-[#EFF5F7]/70 p-5 flex items-center gap-3 text-sm text-[#31525E]">
                  <div className="w-9 h-9 rounded-lg bg-zinc-200/80 animate-pulse" />
                  <span>Generating your visual in {aspect}…</span>
                </div>
              </div>
            )}
            <div ref={feedEndRef} />
          </div>
        )}
      </div>

      {/* Bottom-Docked Composer */}
      <div className="border-t border-[#07212B]/10 bg-[#EFF5F7]/70 p-3.5 sm:px-5 sm:py-4 space-y-2.5 shrink-0">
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
                    ? 'border-[#07212B] bg-[#07212B] text-white'
                    : 'border-[#07212B]/10 bg-white text-[#385763] hover:text-[#07212B] hover:border-[#07212B]/15'
                }`}
              >
                {a.id} · {a.useCase}
              </button>
            ))}
          </div>

          {/* Style Dropdown + Quality + Auto-Enhance */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-[#07212B]/10 bg-white p-0.5 text-[10px] font-semibold">
              <button
                type="button"
                onClick={() => setQuality('hd')}
                className={`px-2 py-0.5 rounded-md transition-colors ${
                  quality === 'hd'
                    ? 'bg-[#07212B] text-white'
                    : 'text-[#4F6E79] hover:text-[#07212B]'
                }`}
              >
                HD Studio
              </button>
              <button
                type="button"
                onClick={() => setQuality('fast')}
                className={`px-2 py-0.5 rounded-md transition-colors ${
                  quality === 'fast'
                    ? 'bg-[#07212B] text-white'
                    : 'text-[#4F6E79] hover:text-[#07212B]'
                }`}
              >
                Fast
              </button>
            </div>
            <select
              value={style}
              aria-label="Visual style"
              onChange={(e) => setStyle(e.target.value as ImageStyleId)}
              className="px-2.5 py-1 rounded-lg border border-[#07212B]/10 bg-white text-[11px] text-[#07212B] focus:outline-none focus:border-[#0C7C92]/45"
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
                  ? 'border-[#0C7C92] bg-[#0C7C92]/10 text-[#07212B]'
                  : 'border-[#07212B]/10 bg-white text-[#4F6E79]'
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
            className="p-2.5 rounded-lg border border-amber-200 bg-amber-50 text-amber-800 text-xs flex items-start gap-2"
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
          className="flex items-end gap-2"
        >
          <textarea
            rows={2}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void generate(prompt);
              }
            }}
            placeholder="Describe an image, product scene, ad backdrop, or Instagram visual..."
            className="flex-1 px-3.5 py-2.5 rounded-lg border border-[#07212B]/10 bg-white text-base sm:text-sm text-[#07212B] placeholder-[#5B7883] focus:outline-none focus:border-[#0C7C92]/45 resize-none max-h-32 leading-relaxed"
          />
          <button
            type="submit"
            disabled={loading || !prompt.trim()}
            className="px-4 py-2.5 rounded-lg bg-[#07212B] hover:bg-[#0A3140] text-white text-sm font-medium inline-flex items-center gap-1.5 disabled:opacity-40 shrink-0 transition-colors"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            Generate
          </button>
        </form>

        <label className="flex items-center gap-2 text-[11px] text-[#4F6E79] cursor-pointer">
          <input
            type="checkbox"
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
            className="rounded border-[#07212B]/15 bg-white text-[#07212B]"
          />
          <span>I agree to secure cloud AI processing to generate images from my prompt.</span>
        </label>
      </div>
    </div>
  );
}
