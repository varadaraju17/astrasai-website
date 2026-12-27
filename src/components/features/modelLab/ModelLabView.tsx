'use client';

import React, { useMemo, useState } from 'react';
import { Cpu, FlaskConical, Terminal } from 'lucide-react';
import {
  compareGpuVsApiCost,
  estimateVramGb,
  simulateContinuousBatching,
  tokenizePreview,
  type QuantBits,
} from '@/lib/modelLab/calculators';

export function ModelLabView() {
  const [sampleText, setSampleText] = useState(
    'Astras AI runs free-only multi-agent workflows with strict budget guards.'
  );
  const [paramsB, setParamsB] = useState(8);
  const [quantBits, setQuantBits] = useState<QuantBits>(4);
  const [contextTokens, setContextTokens] = useState(8192);
  const [monthlyRequests, setMonthlyRequests] = useState(50_000);
  const [gpuHourlyUsd, setGpuHourlyUsd] = useState(0.5);
  const [batchSize, setBatchSize] = useState(4);

  const tok = useMemo(() => tokenizePreview(sampleText), [sampleText]);
  const vram = useMemo(
    () => estimateVramGb({ paramsB, quantBits, contextTokens }),
    [paramsB, quantBits, contextTokens]
  );
  const cost = useMemo(
    () =>
      compareGpuVsApiCost({
        monthlyRequests,
        avgInputTokens: 1_200,
        avgOutputTokens: 350,
        apiInputUsdPerM: 0.15,
        apiOutputUsdPerM: 0.6,
        gpuHourlyUsd,
      }),
    [monthlyRequests, gpuHourlyUsd]
  );
  const batchSim = useMemo(
    () =>
      simulateContinuousBatching({
        requestLengths: [40, 180, 65, 220, 90, 50, 160, 75],
        staticBatchSize: batchSize,
      }),
    [batchSize]
  );

  return (
    <div className="space-y-6">
      <section className="space-y-3 rounded-2xl border border-[#07212B]/10 bg-white/80 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-[#07212B]">
            <FlaskConical className="h-4 w-4 text-[#0C7C92]" />
            Approximate Tokenizer Preview
          </h2>
          <span className="rounded-full bg-[#07212B]/10 px-2.5 py-0.5 text-[10px] font-semibold uppercase text-[#3A535E]">
            Approximate · Local
          </span>
        </div>
        <textarea
          aria-label="Text to tokenize"
          value={sampleText}
          onChange={(e) => setSampleText(e.target.value)}
          rows={2}
          className="w-full rounded-xl border border-[#07212B]/15 bg-white px-3 py-2 text-sm text-[#07212B]"
        />
        <p className="text-xs text-[#3A535E]">
          Tokens: <strong>{tok.tokenCount}</strong> · Chars: <strong>{tok.charCount}</strong> ·
          Chars/token: <strong>{tok.charsPerToken}</strong>
        </p>
        <div className="flex flex-wrap gap-1.5">
          {tok.tokens.map((t, i) => (
            <span
              key={`${t}-${i}`}
              className="rounded-md border border-[#0C7C92]/25 bg-[#0C7C92]/5 px-1.5 py-0.5 font-mono text-[11px] text-[#07212B]"
            >
              {t}
            </span>
          ))}
        </div>
      </section>

      <section className="space-y-4 rounded-2xl border border-[#07212B]/10 bg-white/80 p-5">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-[#07212B]">
          <Cpu className="h-4 w-4 text-[#0C7C92]" />
          VRAM, KV Cache &amp; Quantization Calculator (FP16 / INT8 / INT4 GGUF)
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <label className="block text-xs font-semibold text-[#3A535E]">
            Model Size: {paramsB}B params
            <input
              type="range"
              min={1}
              max={70}
              value={paramsB}
              onChange={(e) => setParamsB(Number(e.target.value))}
              className="mt-1 w-full accent-[#0C7C92]"
            />
          </label>
          <label className="block text-xs font-semibold text-[#3A535E]">
            Quantization
            <select
              value={quantBits}
              onChange={(e) => setQuantBits(Number(e.target.value) as QuantBits)}
              className="mt-1 w-full rounded-xl border border-[#07212B]/15 bg-white px-3 py-2 text-sm text-[#07212B]"
            >
              <option value={16}>FP16 (16-bit)</option>
              <option value={8}>INT8 (8-bit)</option>
              <option value={4}>INT4 / Q4_K_M GGUF (4-bit)</option>
            </select>
          </label>
          <label className="block text-xs font-semibold text-[#3A535E]">
            Context Window: {contextTokens.toLocaleString()} tok
            <select
              value={contextTokens}
              onChange={(e) => setContextTokens(Number(e.target.value))}
              className="mt-1 w-full rounded-xl border border-[#07212B]/15 bg-white px-3 py-2 text-sm text-[#07212B]"
            >
              <option value={2048}>2,048</option>
              <option value={4096}>4,096</option>
              <option value={8192}>8,192</option>
              <option value={32768}>32,768</option>
              <option value={131072}>131,072</option>
            </select>
          </label>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-[#07212B]/10 bg-[#F7FAFB] p-3 text-xs">
            Weights: <strong className="block text-lg text-[#07212B]">{vram.weightsGb} GB</strong>
          </div>
          <div className="rounded-xl border border-[#07212B]/10 bg-[#F7FAFB] p-3 text-xs">
            KV Cache: <strong className="block text-lg text-[#07212B]">{vram.kvCacheGb} GB</strong>
          </div>
          <div className="rounded-xl border border-[#07212B]/10 bg-[#F7FAFB] p-3 text-xs">
            Total Est.: <strong className="block text-lg text-[#0C7C92]">{vram.totalGb} GB</strong>
          </div>
          <div className="rounded-xl border border-[#07212B]/10 bg-[#F7FAFB] p-3 text-xs">
            Hardware:{' '}
            <strong className="block text-sm text-[#07212B]">{vram.recommendedGpu}</strong>
          </div>
        </div>
      </section>

      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="space-y-3 rounded-2xl border border-[#07212B]/10 bg-white/80 p-5">
          <h2 className="text-sm font-semibold text-[#07212B]">GPU vs API Cost Break-Even</h2>
          <div className="grid grid-cols-2 gap-3">
            <label className="text-xs font-semibold text-[#3A535E]">
              Monthly Requests
              <input
                type="number"
                min={0}
                value={monthlyRequests}
                onChange={(e) => setMonthlyRequests(Number(e.target.value))}
                className="mt-1 w-full rounded-xl border border-[#07212B]/15 bg-white px-3 py-1.5 text-sm text-[#07212B]"
              />
            </label>
            <label className="text-xs font-semibold text-[#3A535E]">
              GPU USD/hour
              <input
                type="number"
                step={0.1}
                min={0.1}
                value={gpuHourlyUsd}
                onChange={(e) => setGpuHourlyUsd(Number(e.target.value))}
                className="mt-1 w-full rounded-xl border border-[#07212B]/15 bg-white px-3 py-1.5 text-sm text-[#07212B]"
              />
            </label>
          </div>
          <div className="rounded-xl border border-[#07212B]/10 bg-[#F7FAFB] p-3 text-xs text-[#07212B]">
            <p>
              Est. API: <strong>${cost.monthlyApiUsd}/mo</strong> vs Dedicated GPU:{' '}
              <strong>${cost.monthlyGpuUsd}/mo</strong>
            </p>
            <p className="mt-1">
              Cheaper option: <strong className="text-[#0C7C92]">{cost.cheaperOption}</strong> ·
              Break-even: <strong>{cost.breakEvenRequests.toLocaleString()} req/mo</strong>
            </p>
          </div>
        </div>

        <div className="space-y-3 rounded-2xl border border-[#07212B]/10 bg-white/80 p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[#07212B]">
              vLLM Batching &amp; PagedAttention
            </h2>
            <span className="rounded-full bg-[#C97A1B]/10 px-2 py-0.5 text-[10px] font-semibold uppercase text-[#9A5B10]">
              Simulation Only
            </span>
          </div>
          <label className="block text-xs font-semibold text-[#3A535E]">
            Static Batch Size: {batchSize}
            <input
              type="range"
              min={1}
              max={8}
              value={batchSize}
              onChange={(e) => setBatchSize(Number(e.target.value))}
              className="mt-1 w-full accent-[#0C7C92]"
            />
          </label>
          <div className="rounded-xl border border-[#07212B]/10 bg-[#F7FAFB] p-3 text-xs text-[#07212B]">
            <p>
              Static padded steps: <strong>{batchSim.staticBatchTotalSteps}</strong> vs Continuous:{' '}
              <strong>{batchSim.continuousBatchTotalSteps}</strong>
            </p>
            <p className="mt-1">
              Est. compute saved:{' '}
              <strong className="text-[#0C7C92]">{batchSim.estimatedUtilizationGainPct}%</strong> ·
              PagedAttention KV saved: <strong>~{batchSim.pagedAttentionMemorySavedPct}%</strong>
            </p>
            <p className="mt-1 text-[11px] text-[#4B6470]">{batchSim.note}</p>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-[#07212B]/10 bg-white/80 p-5">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-[#07212B]">
          <Terminal className="h-4 w-4 text-[#0C7C92]" />
          Local Inference &amp; Docker Compose Profile (₹0 Software Cost)
        </h2>
        <pre className="mt-3 overflow-x-auto rounded-xl bg-[#07212B] p-4 font-mono text-xs text-[#EFF5F7]">{`# Start local FastAPI + optional Valkey, pgvector, Ollama, Prometheus, Grafana:
docker compose -f docker-compose.local.yml --profile lab up -d

# Optional local quantized model via Ollama (OpenAI-compatible at :11434):
ollama pull qwen2.5:3b`}</pre>
      </section>
    </div>
  );
}
