'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { Copy, Globe } from 'lucide-react';
import {
  buildMultilingualSystemPrompt,
  detectDominantLanguage,
  SUPPORTED_LANGUAGES,
  type SupportedLanguageCode,
} from '@/lib/v51/multilingual';

export function MultilingualAssistantView() {
  const [targetLang, setTargetLang] = useState<SupportedLanguageCode>('kn');
  const [allowMixed, setAllowMixed] = useState(true);
  const [sampleInput, setSampleInput] = useState('ನಮಸ್ಕಾರ, website pricing ಬಗ್ಗೆ details ಬೇಕು');
  const [copied, setCopied] = useState(false);

  const detected = useMemo(() => detectDominantLanguage(sampleInput), [sampleInput]);
  const systemPrompt = useMemo(
    () => buildMultilingualSystemPrompt(targetLang, { allowMixedLanguage: allowMixed }),
    [targetLang, allowMixed]
  );

  const handleCopy = async () => {
    await navigator.clipboard.writeText(systemPrompt);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {SUPPORTED_LANGUAGES.map((lang) => (
          <button
            key={lang.code}
            type="button"
            onClick={() => setTargetLang(lang.code)}
            className={`rounded-2xl border p-4 text-left transition ${
              targetLang === lang.code
                ? 'border-[#0C7C92] bg-[#EDF4F6]'
                : 'border-[#07212B]/10 bg-white/80 hover:border-[#0C7C92]/40'
            }`}
          >
            <p className="text-sm font-semibold text-[#07212B]">{lang.name}</p>
            <p className="text-base font-bold text-[#0C7C92]">{lang.nativeName}</p>
            <p className="mt-1 text-[11px] text-[#4A6B78]">{lang.locale}</p>
          </button>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-3 rounded-2xl border border-[#07212B]/10 bg-white/80 p-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#07212B]">
            <Globe className="h-4 w-4 text-[#0C7C92]" aria-hidden="true" />
            0-token script & mixed-language detector
          </div>
          <textarea
            rows={3}
            value={sampleInput}
            onChange={(e) => setSampleInput(e.target.value)}
            placeholder="Paste a customer message in English, Hindi, Kannada, Telugu, or Tamil…"
            className="w-full rounded-xl border border-[#07212B]/15 p-3 text-xs text-[#07212B]"
          />
          <p className="text-xs text-[#4A6B78]">
            Detected dominant language:{' '}
            <span className="font-semibold uppercase text-[#07212B]">{detected.code}</span> ·
            Mixed-language:{' '}
            <span className="font-semibold text-[#07212B]">{detected.mixed ? 'Yes' : 'No'}</span>
          </p>
        </div>

        <div className="space-y-3 rounded-2xl border border-[#07212B]/10 bg-white/80 p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[#07212B]">System prompt instruction</h2>
            <label className="flex items-center gap-1.5 text-xs text-[#4A6B78]">
              <input
                type="checkbox"
                checked={allowMixed}
                onChange={(e) => setAllowMixed(e.target.checked)}
              />
              Allow code-mixing
            </label>
          </div>
          <pre className="whitespace-pre-wrap rounded-xl bg-[#EDF4F6] p-3 text-xs text-[#07212B]">
            {systemPrompt}
          </pre>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0C7C92] px-4 py-2 text-xs font-semibold text-white"
            >
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              {copied ? 'Copied!' : 'Copy instruction'}
            </button>
            <Link
              href="/workspace/chat"
              className="rounded-xl border border-[#07212B]/15 bg-white px-4 py-2 text-xs font-semibold text-[#07212B]"
            >
              Use in AI Chat
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
