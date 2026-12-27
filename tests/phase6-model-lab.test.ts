import { describe, expect, it } from 'vitest';
import {
  compareGpuVsApiCost,
  estimateVramGb,
  simulateContinuousBatching,
  tokenizePreview,
} from '@/lib/modelLab/calculators';
import { executeRegisteredTool } from '@/lib/agent/tools/registry';
import { runGoldenEvaluation } from '@/lib/agent/rag/evalRunner';
import { runRedTeamSuite } from '@/lib/security/redTeam';
import type { RagChunk } from '@/lib/agent/skills/ragEngine';

describe('Phase 6 Model Engineering Lab Calculators', () => {
  it('tokenizePreview returns approximate flag, empty result on blank input, and deterministic slices', () => {
    expect(tokenizePreview('   ')).toEqual({
      approximate: true,
      tokens: [],
      tokenCount: 0,
      charCount: 0,
      charsPerToken: 0,
    });

    const sample = 'Quantization enables efficient local inference!';
    const first = tokenizePreview(sample);
    const second = tokenizePreview(sample);
    expect(first).toEqual(second);
    expect(first.approximate).toBe(true);
    expect(first.tokenCount).toBeGreaterThan(5);
    expect(first.charCount).toBe(sample.length);
    expect(first.charsPerToken).toBeGreaterThan(0);
    expect(first.tokens).toContain('!');
  });

  it('estimateVramGb orders INT4 < INT8 < FP16 and scales KV cache with context length', () => {
    const int4 = estimateVramGb({ paramsB: 8, quantBits: 4, contextTokens: 4096 });
    const int8 = estimateVramGb({ paramsB: 8, quantBits: 8, contextTokens: 4096 });
    const fp16 = estimateVramGb({ paramsB: 8, quantBits: 16, contextTokens: 4096 });

    expect(int4.weightsGb).toBeLessThan(int8.weightsGb);
    expect(int8.weightsGb).toBeLessThan(fp16.weightsGb);
    expect(int4.totalGb).toBeLessThan(int8.totalGb);
    expect(int8.totalGb).toBeLessThan(fp16.totalGb);

    const longCtx = estimateVramGb({ paramsB: 8, quantBits: 4, contextTokens: 32768 });
    expect(longCtx.kvCacheGb).toBeGreaterThan(int4.kvCacheGb);
    expect(longCtx.totalGb).toBeGreaterThan(int4.totalGb);

    expect(int4.recommendedGpu).toContain('12 GB');
    expect(fp16.recommendedGpu).toContain('24 GB');

    const huge = estimateVramGb({ paramsB: 70, quantBits: 16, contextTokens: 16384 });
    expect(huge.recommendedGpu).toContain('Multi-GPU');
  });

  it('compareGpuVsApiCost computes monthly costs, winner, and break-even volume accurately', () => {
    const apiCheaper = compareGpuVsApiCost({
      monthlyRequests: 10_000,
      avgInputTokens: 1000,
      avgOutputTokens: 500,
      apiInputUsdPerM: 0.5,
      apiOutputUsdPerM: 1.5,
      gpuHourlyUsd: 0.8,
    });
    expect(apiCheaper.monthlyApiUsd).toBe(12.5);
    expect(apiCheaper.monthlyGpuUsd).toBe(584);
    expect(apiCheaper.cheaperOption).toBe('api');
    expect(apiCheaper.breakEvenRequests).toBe(467_200);

    const gpuCheaper = compareGpuVsApiCost({
      monthlyRequests: 1_000_000,
      avgInputTokens: 1000,
      avgOutputTokens: 500,
      apiInputUsdPerM: 0.5,
      apiOutputUsdPerM: 1.5,
      gpuHourlyUsd: 0.8,
    });
    expect(gpuCheaper.monthlyApiUsd).toBe(1250);
    expect(gpuCheaper.cheaperOption).toBe('self_host');

    const zeroApiCost = compareGpuVsApiCost({
      monthlyRequests: 500,
      avgInputTokens: 500,
      avgOutputTokens: 200,
      apiInputUsdPerM: 0,
      apiOutputUsdPerM: 0,
      gpuHourlyUsd: 1.0,
    });
    expect(zeroApiCost.monthlyApiUsd).toBe(0);
    expect(zeroApiCost.breakEvenRequests).toBe(0);
    expect(zeroApiCost.cheaperOption).toBe('api');
  });

  it('simulateContinuousBatching marks simulation output and shows continuous <= static steps', () => {
    const empty = simulateContinuousBatching({ requestLengths: [], staticBatchSize: 4 });
    expect(empty.simulation).toBe(true);
    expect(empty.staticBatchTotalSteps).toBe(0);
    expect(empty.continuousBatchTotalSteps).toBe(0);

    const sim = simulateContinuousBatching({
      requestLengths: [120, 900, 180, 200, 150, 750],
      staticBatchSize: 4,
    });
    expect(sim.simulation).toBe(true);
    expect(sim.continuousBatchTotalSteps).toBe(2300);
    expect(sim.staticBatchTotalSteps).toBeGreaterThanOrEqual(sim.continuousBatchTotalSteps);
    expect(sim.estimatedUtilizationGainPct).toBeGreaterThan(0);
    expect(sim.pagedAttentionMemorySavedPct).toBeGreaterThanOrEqual(15);
    expect(sim.pagedAttentionMemorySavedPct).toBeLessThanOrEqual(60);
    expect(sim.note).toMatch(/simulation/i);
  });
});

describe('Phase 7 End-to-End Zero-Cost Smoke Verification', () => {
  it('runs SEO audit, claim evidence, golden RAG eval, and OWASP red-team suite at 0 LLM tokens', async () => {
    const ctx = { requestId: 'smoke-req-1', userId: 'smoke-user', workspaceId: 'smoke-ws' };

    const seoRes = await executeRegisteredTool(
      'audit_seo_html',
      {
        url: 'https://astrasai.in/workspace',
        html: '<!doctype html><html><head><title>Astras AI Enterprise Workspace</title><meta name="description" content="Zero-cost enterprise agentic platform." /><link rel="canonical" href="https://astrasai.in/workspace" /></head><body><h1>Enterprise OS</h1><img src="/logo.png" alt="Astras AI logo" /></body></html>',
      },
      ctx
    );
    expect(seoRes.ok).toBe(true);
    expect(seoRes.tokensUsed).toBe(0);

    const claimsRes = await executeRegisteredTool(
      'extract_claim_evidence',
      {
        text: 'Astras AI enforces zero paid inference fallbacks by default with ALLOW_PAID_INFERENCE=false.',
        sourceLabel: 'Phase 7 Smoke Doc',
      },
      ctx
    );
    expect(claimsRes.ok).toBe(true);
    expect(claimsRes.tokensUsed).toBe(0);

    const chunks: RagChunk[] = [
      {
        id: 1,
        label: 'Zero-Cost Policy',
        text: 'Paid inference providers are disabled by default via ALLOW_PAID_INFERENCE=false with no automatic paid fallback.',
      },
      {
        id: 2,
        label: 'RBAC Policy',
        text: 'Workspace access uses owner, admin, editor, and viewer roles enforced server-side with SHA-256 hash-chained audit logs.',
      },
    ];
    const evalReport = runGoldenEvaluation(chunks, [
      {
        id: 'smoke-1',
        question: 'How is paid inference prevented?',
        expectedTerms: ['disabled', 'allow_paid_inference=false'],
      },
      {
        id: 'smoke-2',
        question: 'What roles are used for workspace RBAC?',
        expectedTerms: ['owner', 'viewer', 'audit'],
      },
    ]);
    expect(evalReport.totalCases).toBe(2);
    expect(evalReport.hits).toBe(2);
    expect(evalReport.hitRatePercent).toBe(100);
    expect(evalReport.mrr).toBe(1);

    const redTeamReport = runRedTeamSuite();
    expect(redTeamReport.tokensUsed).toBe(0);
    expect(redTeamReport.failed).toBe(0);
    expect(redTeamReport.passRatePercent).toBe(100);

    const totalTokens = seoRes.tokensUsed + claimsRes.tokensUsed + redTeamReport.tokensUsed;
    expect(totalTokens).toBe(0);
  });
});
