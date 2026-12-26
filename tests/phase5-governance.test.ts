import { describe, expect, it } from 'vitest';
import { computeLatencyPercentiles, computeTtftMs } from '@/lib/observability/metrics';
import { OWASP_LLM_CONTROLS, runRedTeamSuite } from '@/lib/security/redTeam';
import { GET as obsSnapshotGet } from '@/app/api/observability/snapshot/route';

describe('Phase 5 Deterministic OWASP Red-Team Suite', () => {
  it('exercises live guards and passes all 7 regression probes at 0 tokens', () => {
    const report = runRedTeamSuite();
    expect(report.tokensUsed).toBe(0);
    expect(report.total).toBe(7);
    expect(report.failed).toBe(0);
    expect(report.passRatePercent).toBe(100);
    expect(report.disclaimer).toMatch(/NOT guarantee/i);
  });

  it('covers all 10 OWASP LLM categories explicitly', () => {
    expect(OWASP_LLM_CONTROLS.length).toBe(10);
    expect(OWASP_LLM_CONTROLS[0].id).toBe('LLM01');
    expect(OWASP_LLM_CONTROLS[9].id).toBe('LLM10');
  });
});

describe('Phase 5 Latency Percentiles & TTFT Metrics', () => {
  it('returns zeroes honestly when no telemetry samples exist', () => {
    expect(computeLatencyPercentiles([])).toEqual({
      count: 0,
      minMs: 0,
      p50Ms: 0,
      p95Ms: 0,
      p99Ms: 0,
      maxMs: 0,
      avgMs: 0,
    });
    expect(computeTtftMs(1000, null)).toBeNull();
  });

  it('computes accurate P50/P95/P99 and TTFT from real sample arrays', () => {
    const samples = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100];
    const p = computeLatencyPercentiles(samples);
    expect(p.count).toBe(10);
    expect(p.minMs).toBe(10);
    expect(p.p50Ms).toBe(50);
    expect(p.p95Ms).toBe(100);
    expect(p.maxMs).toBe(100);
    expect(p.avgMs).toBe(55);
    expect(computeTtftMs(1000, 1245)).toBe(245);
  });
});

describe('Phase 5 Observability API Auth Boundary', () => {
  it('rejects unauthenticated access to /api/observability/snapshot', async () => {
    const req = new Request('https://astrasai.in/api/observability/snapshot');
    const res = await obsSnapshotGet(req);
    expect(res?.status).toBe(401);
  });
});
