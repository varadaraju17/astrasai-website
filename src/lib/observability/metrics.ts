export interface LatencyPercentiles {
  count: number;
  minMs: number;
  p50Ms: number;
  p95Ms: number;
  p99Ms: number;
  maxMs: number;
  avgMs: number;
}

function percentileFromSorted(sorted: readonly number[], pct: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((pct / 100) * sorted.length) - 1));
  return Math.round(sorted[idx]);
}

/**
 * Pure latency percentile calculator (P50, P95, P99) for real telemetry samples.
 * Never fabricates baseline numbers when count is 0.
 */
export function computeLatencyPercentiles(samplesMs: readonly number[]): LatencyPercentiles {
  const clean = samplesMs.filter((n) => Number.isFinite(n) && n >= 0).sort((a, b) => a - b);
  if (clean.length === 0) {
    return { count: 0, minMs: 0, p50Ms: 0, p95Ms: 0, p99Ms: 0, maxMs: 0, avgMs: 0 };
  }
  const sum = clean.reduce((acc, v) => acc + v, 0);
  return {
    count: clean.length,
    minMs: Math.round(clean[0]),
    p50Ms: percentileFromSorted(clean, 50),
    p95Ms: percentileFromSorted(clean, 95),
    p99Ms: percentileFromSorted(clean, 99),
    maxMs: Math.round(clean[clean.length - 1]),
    avgMs: Math.round(sum / clean.length),
  };
}

/**
 * Computes time-to-first-token (TTFT) from stream start and first non-empty chunk timestamps.
 */
export function computeTtftMs(startedAtMs: number, firstChunkAtMs: number | null): number | null {
  if (
    firstChunkAtMs === null ||
    !Number.isFinite(startedAtMs) ||
    !Number.isFinite(firstChunkAtMs)
  ) {
    return null;
  }
  return Math.max(0, Math.round(firstChunkAtMs - startedAtMs));
}

const MAX_LATENCY_SAMPLES = 200;
const gatewayLatencySamples: number[] = [];

/**
 * Records a real measured gateway execution latency (ms) into a bounded ring buffer.
 * Zero synthetic entries are seeded; returns count=0 when no live calls have run.
 */
export function recordGatewayLatencySample(latencyMs: number): void {
  if (!Number.isFinite(latencyMs) || latencyMs < 0) return;
  if (gatewayLatencySamples.length >= MAX_LATENCY_SAMPLES) {
    gatewayLatencySamples.shift();
  }
  gatewayLatencySamples.push(Math.round(latencyMs));
}

export function getGatewayLatencySnapshot(): LatencyPercentiles {
  return computeLatencyPercentiles(gatewayLatencySamples);
}

export function resetGatewayLatencySamples(): void {
  gatewayLatencySamples.length = 0;
}
