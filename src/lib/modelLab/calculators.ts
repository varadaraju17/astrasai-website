export type QuantBits = 16 | 8 | 4;

export interface TokenPreviewResult {
  approximate: true;
  tokens: string[];
  tokenCount: number;
  charCount: number;
  charsPerToken: number;
}

/**
 * Transparent approximate subword tokenizer preview for education & budget estimation.
 * Clearly labeled approximate (real counts vary per model tokenizer, e.g. cl100k / SentencePiece).
 */
export function tokenizePreview(rawText: string): TokenPreviewResult {
  const text = rawText.trim();
  if (!text) {
    return { approximate: true, tokens: [], tokenCount: 0, charCount: 0, charsPerToken: 0 };
  }
  const chunks = text.match(/[A-Za-z0-9]+|[^\sA-Za-z0-9]/g) ?? [];
  const tokens: string[] = [];
  for (const chunk of chunks) {
    if (chunk.length <= 5) {
      tokens.push(chunk);
    } else {
      for (let i = 0; i < chunk.length; i += 4) {
        tokens.push(chunk.slice(i, i + 4));
      }
    }
  }
  return {
    approximate: true,
    tokens: tokens.slice(0, 120),
    tokenCount: tokens.length,
    charCount: text.length,
    charsPerToken: Math.round((text.length / Math.max(1, tokens.length)) * 100) / 100,
  };
}

export interface VramEstimate {
  weightsGb: number;
  kvCacheGb: number;
  overheadGb: number;
  totalGb: number;
  recommendedGpu: string;
}

/**
 * Estimates single-stream inference VRAM for dense models:
 * - Weights ≈ paramsB * (quantBits / 8) GB (with ~10% quantization metadata buffer on 4/8-bit)
 * - KV cache ≈ contextTokens * (0.00012 * paramsB) GB (order-of-magnitude GQA/MHA approximation)
 */
export function estimateVramGb(params: {
  paramsB: number;
  quantBits: QuantBits;
  contextTokens: number;
}): VramEstimate {
  const p = Math.max(0.5, params.paramsB);
  const ctx = Math.max(512, params.contextTokens);
  const metadataMultiplier = params.quantBits === 16 ? 1 : 1.1;
  const weightsGb = p * (params.quantBits / 8) * metadataMultiplier;
  const kvCacheGb = (ctx / 1_000) * Math.max(0.08, p * 0.045);
  const overheadGb = Math.max(1.2, weightsGb * 0.12);
  const totalGb = weightsGb + kvCacheGb + overheadGb;

  const r = (n: number) => Math.round(n * 100) / 100;
  const recommendedGpu =
    totalGb <= 12
      ? 'Laptop 16 GB RAM / RTX 3060 (12 GB)'
      : totalGb <= 22
        ? 'RTX 4090 / A10G (24 GB)'
        : totalGb <= 44
          ? 'A6000 / L40S (48 GB)'
          : totalGb <= 76
            ? 'A100 / H100 (80 GB)'
            : 'Multi-GPU (2×–8× 80 GB) or API';

  return {
    weightsGb: r(weightsGb),
    kvCacheGb: r(kvCacheGb),
    overheadGb: r(overheadGb),
    totalGb: r(totalGb),
    recommendedGpu,
  };
}

export interface CostComparisonResult {
  monthlyApiUsd: number;
  monthlyGpuUsd: number;
  cheaperOption: 'api' | 'self_host';
  breakEvenRequests: number;
}

export function compareGpuVsApiCost(params: {
  monthlyRequests: number;
  avgInputTokens: number;
  avgOutputTokens: number;
  apiInputUsdPerM: number;
  apiOutputUsdPerM: number;
  gpuHourlyUsd: number;
}): CostComparisonResult {
  const reqs = Math.max(0, params.monthlyRequests);
  const costPerReq =
    (params.avgInputTokens / 1_000_000) * params.apiInputUsdPerM +
    (params.avgOutputTokens / 1_000_000) * params.apiOutputUsdPerM;
  const monthlyApiUsd = Math.round(reqs * costPerReq * 100) / 100;
  const monthlyGpuUsd = Math.round(params.gpuHourlyUsd * 730 * 100) / 100;
  const breakEvenRequests =
    costPerReq > 0 ? Math.ceil(monthlyGpuUsd / costPerReq) : Number.POSITIVE_INFINITY;

  return {
    monthlyApiUsd,
    monthlyGpuUsd,
    cheaperOption: monthlyApiUsd <= monthlyGpuUsd ? 'api' : 'self_host',
    breakEvenRequests: Number.isFinite(breakEvenRequests) ? breakEvenRequests : 0,
  };
}

export interface BatchingSimulationResult {
  simulation: true;
  staticBatchTotalSteps: number;
  continuousBatchTotalSteps: number;
  estimatedUtilizationGainPct: number;
  pagedAttentionMemorySavedPct: number;
  note: string;
}

/**
 * Educational simulation contrasting static padding batches vs continuous batching & PagedAttention.
 * Not a live GPU benchmark.
 */
export function simulateContinuousBatching(params: {
  requestLengths: readonly number[];
  staticBatchSize: number;
}): BatchingSimulationResult {
  const lengths = params.requestLengths.filter((n) => n > 0).slice(0, 64);
  if (lengths.length === 0) {
    return {
      simulation: true,
      staticBatchTotalSteps: 0,
      continuousBatchTotalSteps: 0,
      estimatedUtilizationGainPct: 0,
      pagedAttentionMemorySavedPct: 0,
      note: 'Simulation only — add request token lengths to compare.',
    };
  }
  const bs = Math.max(1, Math.min(16, params.staticBatchSize));
  let staticTotal = 0;
  for (let i = 0; i < lengths.length; i += bs) {
    const batch = lengths.slice(i, i + bs);
    staticTotal += Math.max(...batch) * batch.length;
  }
  const continuousTotal = lengths.reduce((sum, l) => sum + l, 0);
  const gain =
    staticTotal > 0 ? Math.round(((staticTotal - continuousTotal) / staticTotal) * 100) : 0;

  return {
    simulation: true,
    staticBatchTotalSteps: staticTotal,
    continuousBatchTotalSteps: continuousTotal,
    estimatedUtilizationGainPct: Math.max(0, gain),
    pagedAttentionMemorySavedPct: Math.min(60, Math.max(15, Math.round(gain * 0.8))),
    note: 'Educational simulation (not measured GPU telemetry).',
  };
}
