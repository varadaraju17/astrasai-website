'use client';

import React, { useEffect, useState } from 'react';
import { Check, Copy, Download, Play, ShieldAlert, Sparkles } from 'lucide-react';

interface PublicGatewayModel {
  id: string;
  provider: string;
  label: string;
  tier: 'low' | 'medium' | 'high';
  contextWindow: number;
  maxOutputTokens: number;
  supportsJsonMode: boolean;
  supportsToolCalling: boolean;
  trainsOnData: boolean;
  estimatedRpd: number;
  configured: boolean;
}

interface PlaygroundResult {
  ok: boolean;
  text: string;
  modelId: string;
  provider: string;
  latencyMs: number;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  shadowCostUsd: number;
  actualCostUsd: number | null;
  error?: string;
}

const PROMPT_TEMPLATES = [
  {
    label: 'Executive Brief',
    system: 'You are a concise enterprise strategy advisor. Use bullet points and avoid fluff.',
    prompt:
      'Summarize the top 3 operational risks of deploying multi-step AI agents in a mid-size SaaS company.',
  },
  {
    label: 'Structured JSON',
    system: 'Return strictly valid JSON only with keys: summary, risks (array), nextStep.',
    prompt:
      'Analyze a customer request asking to connect an internal FAQ knowledge base to WhatsApp support.',
  },
  {
    label: 'RAG Citation Check',
    system: 'Answer strictly from supplied facts. State explicitly if information is missing.',
    prompt: `Supplied Facts:
- [Doc 1] Standard support hours are Monday to Friday, 9:00 AM–6:00 PM IST.
- [Doc 2] Free-tier API models enforce daily request limits and do not include an uptime SLA.
- [Doc 3] Production SLAs require a dedicated key or provisioned capacity.

Question: Compare free-tier rate limits vs production SLAs for AI customer support bots, and state whether weekend phone support is included.`,
  },
];

export function PlaygroundView() {
  const [models, setModels] = useState<PublicGatewayModel[]>([]);
  const [freeOnlyMode, setFreeOnlyMode] = useState(true);
  const [compareMode, setCompareMode] = useState(false);
  const [modelA, setModelA] = useState('');
  const [modelB, setModelB] = useState('');
  const [systemPrompt, setSystemPrompt] = useState(PROMPT_TEMPLATES[0].system);
  const [prompt, setPrompt] = useState(PROMPT_TEMPLATES[0].prompt);
  const [temperature, setTemperature] = useState(0.3);
  const [topP, setTopP] = useState(0.9);
  const [maxTokens, setMaxTokens] = useState(512);
  const [jsonMode, setJsonMode] = useState(false);
  const [isConfidential, setIsConfidential] = useState(false);
  const [loading, setLoading] = useState(false);
  const [resA, setResA] = useState<PlaygroundResult | null>(null);
  const [resB, setResB] = useState<PlaygroundResult | null>(null);
  const [copiedCard, setCopiedCard] = useState<string | null>(null);
  const [copyFailedCard, setCopyFailedCard] = useState<string | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    fetch('/api/gateway/models')
      .then((r) => r.json())
      .then((data: { freeOnlyMode?: boolean; models?: PublicGatewayModel[] }) => {
        if (!active) return;
        const list = data.models ?? [];
        setFreeOnlyMode(data.freeOnlyMode !== false);
        setModels(list);
        if (list.length > 0) setModelA(list[0].id);
        if (list.length > 1) setModelB(list[1].id);
      })
      .catch(() => {
        if (active) setError('Unable to load free-tier model registry.');
      });
    return () => {
      active = false;
    };
  }, []);

  async function callModel(preferredModelId: string): Promise<PlaygroundResult> {
    const res = await fetch('/api/gateway/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt,
        systemPrompt,
        preferredModelId: preferredModelId || undefined,
        temperature,
        topP,
        maxTokens,
        jsonMode,
        isConfidential,
      }),
    });
    const data = (await res.json().catch(() => ({}))) as Partial<PlaygroundResult> & {
      error?: string;
    };
    if (!res.ok) {
      return {
        ok: false,
        text: '',
        modelId: preferredModelId,
        provider: 'none',
        latencyMs: 0,
        promptTokens: 0,
        completionTokens: 0,
        totalTokens: 0,
        shadowCostUsd: 0,
        actualCostUsd: data.actualCostUsd ?? null,
        error: data.error || `Request failed (HTTP ${res.status}).`,
      };
    }
    return data as PlaygroundResult;
  }

  async function handleRun(e: React.FormEvent) {
    e.preventDefault();
    if (!prompt.trim() || loading) return;
    setLoading(true);
    setError('');
    setResA(null);
    setResB(null);
    try {
      if (compareMode) {
        const first = await callModel(modelA);
        setResA(first);
        const second = await callModel(modelB);
        setResB(second);
      } else {
        const out = await callModel(modelA);
        setResA(out);
      }
    } finally {
      setLoading(false);
    }
  }

  function handleExport() {
    const payload = JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        freeOnlyMode,
        systemPrompt,
        prompt,
        params: { temperature, topP, maxTokens, jsonMode, isConfidential },
        results: compareMode ? [resA, resB] : [resA],
      },
      null,
      2
    );
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `astras-playground-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const handleCopyResult = async (label: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopyFailedCard(null);
      setCopiedCard(label);
      window.setTimeout(() => setCopiedCard((prev) => (prev === label ? null : prev)), 1500);
    } catch {
      setCopiedCard(null);
      setCopyFailedCard(label);
      window.setTimeout(() => setCopyFailedCard((prev) => (prev === label ? null : prev)), 2000);
    }
  };

  const formatActualCost = (costUsd: number | null) => {
    if (costUsd === null) return 'Untracked';
    if (costUsd === 0) return '$0.00 (free-only policy)';
    return `$${costUsd.toFixed(6)}`;
  };

  const renderCard = (label: string, result: PlaygroundResult | null) => {
    if (!result) {
      return (
        <div className="rounded-2xl border border-dashed border-[#07212B]/15 bg-[#F7FAFB] p-5 text-sm text-[#4B6470]">
          {label}: Run a prompt to inspect latency, tokens, and response output.
        </div>
      );
    }
    return (
      <div className="rounded-2xl border border-[#07212B]/10 bg-white/85 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#07212B]/10 pb-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-[#0C7C92]">{label}</p>
            <p className="text-sm font-semibold text-[#07212B]">{result.modelId}</p>
          </div>
          {result.ok && (
            <button
              type="button"
              onClick={() => void handleCopyResult(label, result.text)}
              className="inline-flex items-center gap-1 rounded-lg border border-[#07212B]/15 px-2.5 py-1 text-xs font-medium text-[#07212B] hover:bg-[#EDF4F6]"
            >
              {copiedCard === label ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-700" />
                  <span className="text-emerald-700">Copied</span>
                </>
              ) : copyFailedCard === label ? (
                <span className="text-rose-700">Copy failed</span>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copy
                </>
              )}
            </button>
          )}
        </div>
        {result.ok ? (
          <>
            <pre className="mt-3 max-h-96 overflow-auto whitespace-pre-wrap break-words font-sans text-sm leading-relaxed text-[#07212B]">
              {result.text}
            </pre>
            <div className="mt-4 flex flex-wrap gap-3 border-t border-[#07212B]/10 pt-3 text-xs text-[#3A535E]">
              <span>Latency: {result.latencyMs} ms</span>
              <span>Tokens: {result.totalTokens}</span>
              <span>Shadow API Value: ${result.shadowCostUsd.toFixed(6)}</span>
              <span className="font-semibold text-[#0C7C92]">
                Actual Cost: {formatActualCost(result.actualCostUsd)}
              </span>
            </div>
          </>
        ) : (
          <p className="mt-3 text-sm text-rose-700">{result.error || 'Request unavailable.'}</p>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-[#07212B]/10 bg-white/80 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#07212B]">
            <Sparkles className="h-4 w-4 text-[#0C7C92]" />
            Free-Tier Provider Availability
          </div>
          <span className="rounded-full bg-[#0C7C92]/10 px-2.5 py-0.5 text-xs font-semibold text-[#0C7C92]">
            {freeOnlyMode ? 'Free-Only Policy Lock Active' : 'Custom Mode'}
          </span>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {models.map((m) => (
            <span
              key={m.id}
              className={`rounded-full border px-2.5 py-1 text-[11px] font-medium ${
                m.configured
                  ? 'border-[#0C7C92]/30 bg-[#0C7C92]/5 text-[#07212B]'
                  : 'border-[#07212B]/10 bg-[#EDF4F6] text-[#4B6470]'
              }`}
            >
              {m.label} · {m.configured ? 'Key Ready' : 'Not Configured'}
              {m.trainsOnData ? ' · Non-confidential' : ''}
            </span>
          ))}
        </div>
      </div>

      <form
        onSubmit={handleRun}
        className="space-y-4 rounded-2xl border border-[#07212B]/10 bg-white/80 p-5"
      >
        <div className="flex flex-wrap items-center gap-2">
          {PROMPT_TEMPLATES.map((tpl) => (
            <button
              key={tpl.label}
              type="button"
              onClick={() => {
                setSystemPrompt(tpl.system);
                setPrompt(tpl.prompt);
                setJsonMode(tpl.label === 'Structured JSON');
              }}
              className="rounded-lg border border-[#07212B]/15 bg-[#F7FAFB] px-2.5 py-1 text-xs font-medium text-[#07212B] hover:border-[#0C7C92]/40"
            >
              {tpl.label}
            </button>
          ))}
          <label className="ml-auto inline-flex items-center gap-2 text-xs font-medium text-[#07212B]">
            <input
              type="checkbox"
              checked={compareMode}
              onChange={(e) => setCompareMode(e.target.checked)}
              className="rounded border-[#07212B]/25 text-[#0C7C92]"
            />
            Compare 2 Models (Sequential)
          </label>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block text-xs font-semibold text-[#3A535E]">
            Model A
            <select
              value={modelA}
              onChange={(e) => setModelA(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#07212B]/15 bg-white px-3 py-2 text-sm text-[#07212B]"
            >
              {models.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label} ({m.tier})
                </option>
              ))}
            </select>
          </label>
          {compareMode && (
            <label className="block text-xs font-semibold text-[#3A535E]">
              Model B
              <select
                value={modelB}
                onChange={(e) => setModelB(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#07212B]/15 bg-white px-3 py-2 text-sm text-[#07212B]"
              >
                {models.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label} ({m.tier})
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>

        <label className="block text-xs font-semibold text-[#3A535E]">
          System Prompt
          <textarea
            value={systemPrompt}
            onChange={(e) => setSystemPrompt(e.target.value)}
            rows={2}
            className="mt-1 w-full rounded-xl border border-[#07212B]/15 bg-white px-3 py-2 text-sm text-[#07212B]"
          />
        </label>

        <label className="block text-xs font-semibold text-[#3A535E]">
          User Prompt
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            rows={4}
            required
            className="mt-1 w-full rounded-xl border border-[#07212B]/15 bg-white px-3 py-2 text-sm text-[#07212B]"
          />
        </label>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <label className="block text-xs font-semibold text-[#3A535E]">
            Temperature: {temperature.toFixed(1)}
            <input
              type="range"
              min={0}
              max={1.2}
              step={0.1}
              value={temperature}
              onChange={(e) => setTemperature(Number(e.target.value))}
              className="mt-1 w-full accent-[#0C7C92]"
            />
          </label>
          <label className="block text-xs font-semibold text-[#3A535E]">
            Top-p: {topP.toFixed(2)}
            <input
              type="range"
              min={0.1}
              max={1}
              step={0.05}
              value={topP}
              onChange={(e) => setTopP(Number(e.target.value))}
              className="mt-1 w-full accent-[#0C7C92]"
            />
          </label>
          <label className="block text-xs font-semibold text-[#3A535E]">
            Max Tokens: {maxTokens}
            <input
              type="range"
              min={128}
              max={2048}
              step={64}
              value={maxTokens}
              onChange={(e) => setMaxTokens(Number(e.target.value))}
              className="mt-1 w-full accent-[#0C7C92]"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-4 pt-1">
          <label className="inline-flex items-center gap-2 text-xs font-medium text-[#07212B]">
            <input
              type="checkbox"
              checked={jsonMode}
              onChange={(e) => setJsonMode(e.target.checked)}
              className="rounded border-[#07212B]/25 text-[#0C7C92]"
            />
            Structured JSON Output
          </label>
          <label className="inline-flex items-center gap-2 text-xs font-medium text-[#07212B]">
            <input
              type="checkbox"
              checked={isConfidential}
              onChange={(e) => setIsConfidential(e.target.checked)}
              className="rounded border-[#07212B]/25 text-[#0C7C92]"
            />
            <ShieldAlert className="h-3.5 w-3.5 text-[#9A5B10]" />
            Confidential (Blocks training tiers)
          </label>
          <div className="ml-auto flex items-center gap-2">
            {(resA || resB) && (
              <button
                type="button"
                onClick={handleExport}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#07212B]/15 bg-white px-3 py-2 text-xs font-semibold text-[#07212B] hover:bg-[#EDF4F6]"
              >
                <Download className="h-3.5 w-3.5" />
                Export JSON
              </button>
            )}
            <button
              type="submit"
              disabled={loading || !prompt.trim()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0C7C92] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#0A677A] disabled:opacity-50"
            >
              <Play className="h-4 w-4" />
              {loading ? 'Running...' : 'Run Prompt'}
            </button>
          </div>
        </div>
        {error && <p className="text-xs text-rose-700">{error}</p>}
      </form>

      <div className={`grid grid-cols-1 gap-4 ${compareMode ? 'lg:grid-cols-2' : ''}`}>
        {renderCard('Model A Output', resA)}
        {compareMode && renderCard('Model B Output', resB)}
      </div>
    </div>
  );
}
