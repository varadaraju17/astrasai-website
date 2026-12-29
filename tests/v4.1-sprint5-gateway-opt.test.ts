import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  measureTokenSavings,
  ROUTING_TIER_LADDER,
  selectRoutingProfile,
  TASK_ROUTING_PROFILES,
  type RoutingTaskKind,
} from '@/lib/ai/routingProfiles';
import {
  buildSemanticCacheKey,
  computeSemanticCacheKey,
  getSemanticCache,
  purgeWorkspaceSemanticCache,
  resetSemanticCache,
  setSemanticCache,
} from '@/lib/ai/semanticCache';

describe('V4.1 Sprint 5 — Gateway & Routing Optimization', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.clearAllMocks();
    resetSemanticCache();
    process.env.ALLOW_PAID_INFERENCE = 'false';
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.restoreAllMocks();
  });

  it('defines TASK_ROUTING_PROFILES across all 5 task kinds and deterministic -> high ladder', () => {
    const taskKinds: RoutingTaskKind[] = [
      'classification',
      'rag_qa',
      'code_review',
      'creative_draft',
      'reasoning',
    ];
    expect(Object.keys(TASK_ROUTING_PROFILES).sort()).toEqual([...taskKinds].sort());
    expect(ROUTING_TIER_LADDER).toEqual(['deterministic', 'low', 'medium', 'high']);

    expect(TASK_ROUTING_PROFILES.classification.routingTier).toBe('deterministic');
    expect(TASK_ROUTING_PROFILES.classification.deterministicFirst).toBe(true);
    expect(TASK_ROUTING_PROFILES.classification.temperature).toBe(0);
    expect(TASK_ROUTING_PROFILES.classification.requireJsonMode).toBe(true);

    expect(TASK_ROUTING_PROFILES.rag_qa.routingTier).toBe('low');
    expect(TASK_ROUTING_PROFILES.code_review.routingTier).toBe('medium');
    expect(TASK_ROUTING_PROFILES.creative_draft.routingTier).toBe('medium');
    expect(TASK_ROUTING_PROFILES.creative_draft.temperature).toBeGreaterThan(
      TASK_ROUTING_PROFILES.code_review.temperature
    );
    expect(TASK_ROUTING_PROFILES.reasoning.routingTier).toBe('high');
  });

  it('selectRoutingProfile picks matching free-only tier models and filters by context window', () => {
    const cls = selectRoutingProfile('classification', 2_000);
    expect(cls.freeOnly).toBe(true);
    expect(cls.actualCostUsd).toBeNull();
    expect(cls.fitsContextWindow).toBe(true);
    expect(cls.routingTier).toBe('deterministic');
    expect(cls.effectiveModelTier).toBe('low');
    expect(cls.selectedModel?.supportsJsonMode).toBe(true);
    expect(cls.rejected.some((r) => r.id === 'cloudflare/llama-3.1-8b')).toBe(true);

    const rag = selectRoutingProfile('rag_qa', 40_000);
    expect(rag.selectedModel?.tier).toBe('low');
    expect(rag.selectedModel?.contextWindow).toBeGreaterThanOrEqual(40_000);
    expect(rag.rejected).toContainEqual({
      id: 'cloudflare/llama-3.1-8b',
      reason: 'context_window_exceeded',
    });

    const review = selectRoutingProfile('code_review', 70_000);
    expect(review.selectedModel?.tier).toBe('medium');
    expect(review.selectedModel?.id).toBe('gemini/3.5-flash-lite');
    expect(review.rejected).toContainEqual({
      id: 'groq/qwen3.8-27b',
      reason: 'context_window_exceeded',
    });
    expect(review.rejected).toContainEqual({
      id: 'openrouter/free',
      reason: 'context_window_exceeded',
    });

    // Reasoning prefers high tier when within 131,072 context window
    const reasoningSmall = selectRoutingProfile('reasoning', 32_000);
    expect(reasoningSmall.selectedModel?.id).toBe('groq/gpt-oss-120b');
    expect(reasoningSmall.effectiveModelTier).toBe('high');
    expect(reasoningSmall.tierFallbackUsed).toBe(false);

    // At 250k tokens, high-tier 131k model overflows; falls back to 1M-context free model
    const reasoningLarge = selectRoutingProfile('reasoning', 250_000);
    expect(reasoningLarge.fitsContextWindow).toBe(true);
    expect(reasoningLarge.selectedModel?.id).toBe('gemini/3.5-flash-lite');
    expect(reasoningLarge.effectiveModelTier).toBe('medium');
    expect(reasoningLarge.tierFallbackUsed).toBe(true);

    // Strict tier mode rejects fallback when high-tier models exceed context window
    const reasoningStrict = selectRoutingProfile('reasoning', 250_000, {
      allowTierFallback: false,
    });
    expect(reasoningStrict.fitsContextWindow).toBe(false);
    expect(reasoningStrict.selectedModel).toBeNull();

    // Context exceeding every free model returns null cleanly
    const overflow = selectRoutingProfile('creative_draft', 2_000_000);
    expect(overflow.fitsContextWindow).toBe(false);
    expect(overflow.selectedModel).toBeNull();
    expect(overflow.freeOnly).toBe(true);
    expect(overflow.actualCostUsd).toBeNull();
  });

  it('enforces free-only & confidential invariants in selectRoutingProfile', () => {
    process.env.ALLOW_PAID_INFERENCE = 'true';

    const paidBlocked = selectRoutingProfile('reasoning', 4_000, {
      candidates: [
        'openai/gpt-4o',
        {
          id: 'anthropic/claude-opus',
          provider: 'openrouter',
          model: 'anthropic/claude-opus',
          label: 'Paid Claude',
          tier: 'high',
          contextWindow: 200_000,
          maxOutputTokens: 8192,
          supportsJsonMode: true,
          supportsToolCalling: true,
          supportsParallelTools: true,
          trainsOnData: false,
          freeTier: true,
          estimatedRpd: 1000,
          shadowInputUsdPerM: 15,
          shadowOutputUsdPerM: 75,
        },
        'groq/gpt-oss-20b',
      ],
    });
    expect(paidBlocked.selectedModel?.id).toBe('groq/gpt-oss-20b');
    expect(paidBlocked.rejected).toContainEqual({
      id: 'openai/gpt-4o',
      reason: 'paid_or_unknown_blocked',
    });
    expect(paidBlocked.rejected).toContainEqual({
      id: 'anthropic/claude-opus',
      reason: 'paid_or_unknown_blocked',
    });

    const confidential = selectRoutingProfile('creative_draft', 10_000, {
      isConfidential: true,
    });
    expect(confidential.selectedModel?.trainsOnData).toBe(false);
    expect(confidential.rejected).toContainEqual({
      id: 'gemini/3.5-flash-lite',
      reason: 'confidential_training_blocked',
    });

    expect(() => selectRoutingProfile('unknown_task' as RoutingTaskKind, 1000)).toThrow(RangeError);
  });

  it('invalidates semantic cache entries cleanly across promptVersion and model changes with v1 default', async () => {
    // Backward-compatible default ('v1' omitted === 'v1' explicit)
    const legacyKey = buildSemanticCacheKey({
      workspaceId: 'ws-opt',
      aclTag: 'team',
      modelId: 'groq/gpt-oss-20b',
      normalizedHash: 'deadbeef',
    });
    const explicitV1Key = buildSemanticCacheKey({
      workspaceId: 'ws-opt',
      aclTag: 'team',
      modelId: 'groq/gpt-oss-20b',
      normalizedHash: 'deadbeef',
      promptVersion: 'v1',
    });
    const v2Key = buildSemanticCacheKey({
      workspaceId: 'ws-opt',
      aclTag: 'team',
      modelId: 'groq/gpt-oss-20b',
      normalizedHash: 'deadbeef',
      promptVersion: 'v2',
    });
    expect(legacyKey).toBe('ws-opt:team:groq/gpt-oss-20b:deadbeef');
    expect(explicitV1Key).toBe(legacyKey);
    expect(v2Key).toBe('ws-opt:team:groq/gpt-oss-20b:v2:deadbeef');

    const cDefault = computeSemanticCacheKey({
      workspaceId: 'ws-opt',
      aclTag: 'team',
      modelId: 'groq/gpt-oss-20b',
      query: 'Summarize GST audit rules',
    });
    const cV1 = computeSemanticCacheKey({
      workspaceId: 'ws-opt',
      aclTag: 'team',
      modelId: 'groq/gpt-oss-20b',
      query: 'Summarize GST audit rules',
      promptVersion: 'v1',
    });
    const cV2 = computeSemanticCacheKey({
      workspaceId: 'ws-opt',
      aclTag: 'team',
      modelId: 'groq/gpt-oss-20b',
      query: 'Summarize GST audit rules',
      promptVersion: 'v1.1.0',
    });
    expect(cDefault.key).toBe(cV1.key);
    expect(cV2.key).not.toBe(cV1.key);
    expect(cV2.promptVersionKey).toBe('v1.1.0');

    const now = 1_700_000_000_000;
    await setSemanticCache(
      {
        workspaceId: 'ws-opt',
        aclTag: 'team',
        modelId: 'groq/gpt-oss-20b',
        query: 'Summarize GST audit rules',
      },
      'Cached v1 response',
      { ttlSeconds: 120, nowMs: now }
    );

    // Explicit v1 hits omitted-version entry; v1.1.0 & different model miss cleanly
    const v1Hit = await getSemanticCache(
      {
        workspaceId: 'ws-opt',
        aclTag: 'team',
        modelId: 'groq/gpt-oss-20b',
        query: '  summarize gst audit rules!! ',
        promptVersion: 'v1',
      },
      { nowMs: now + 1000 }
    );
    expect(v1Hit?.hit).toBe(true);
    expect(v1Hit?.value).toBe('Cached v1 response');

    const v2Miss = await getSemanticCache(
      {
        workspaceId: 'ws-opt',
        aclTag: 'team',
        modelId: 'groq/gpt-oss-20b',
        query: 'Summarize GST audit rules',
        promptVersion: 'v1.1.0',
      },
      { nowMs: now + 1000 }
    );
    expect(v2Miss).toBeNull();

    const modelChangeMiss = await getSemanticCache(
      {
        workspaceId: 'ws-opt',
        aclTag: 'team',
        modelId: 'gemini/3.5-flash-lite',
        query: 'Summarize GST audit rules',
        promptVersion: 'v1',
      },
      { nowMs: now + 1000 }
    );
    expect(modelChangeMiss).toBeNull();

    // Storing v1.1.0 keeps both isolated and workspace purge removes both
    await setSemanticCache(
      {
        workspaceId: 'ws-opt',
        aclTag: 'team',
        modelId: 'groq/gpt-oss-20b',
        query: 'Summarize GST audit rules',
        promptVersion: 'v1.1.0',
      },
      'Cached v1.1.0 response',
      { ttlSeconds: 120, nowMs: now + 2000 }
    );
    const v2Hit = await getSemanticCache(
      {
        workspaceId: 'ws-opt',
        aclTag: 'team',
        modelId: 'groq/gpt-oss-20b',
        query: 'Summarize GST audit rules',
        promptVersion: 'v1.1.0',
      },
      { nowMs: now + 3000 }
    );
    expect(v2Hit?.value).toBe('Cached v1.1.0 response');

    const purged = await purgeWorkspaceSemanticCache('ws-opt');
    expect(purged).toBe(2);
  });

  it('measureTokenSavings computes savings ratio, percentage, and quality preservation gates', () => {
    const effective = measureTokenSavings({
      baselineTokens: 2_000,
      optimizedTokens: 800,
      qualityScore: 0.94,
    });
    expect(effective).toEqual({
      baselineTokens: 2_000,
      optimizedTokens: 800,
      tokensSaved: 1_200,
      savingsRatio: 0.6,
      savingsPct: 60,
      qualityScore: 0.94,
      minQualityThreshold: 0.85,
      qualityPreserved: true,
      effectiveOptimization: true,
      status: 'effective',
      actualCostUsd: null,
    });

    const degraded = measureTokenSavings({
      baselineTokens: 1_000,
      optimizedTokens: 300,
      qualityScore: 0.72,
    });
    expect(degraded.tokensSaved).toBe(700);
    expect(degraded.savingsPct).toBe(70);
    expect(degraded.qualityPreserved).toBe(false);
    expect(degraded.effectiveOptimization).toBe(false);
    expect(degraded.status).toBe('quality_degraded');

    const regression = measureTokenSavings({
      baselineTokens: 500,
      optimizedTokens: 650,
      qualityScore: 0.99,
    });
    expect(regression.tokensSaved).toBe(-150);
    expect(regression.savingsPct).toBe(-30);
    expect(regression.qualityPreserved).toBe(true);
    expect(regression.effectiveOptimization).toBe(false);
    expect(regression.status).toBe('no_savings');

    const zeroBaseline = measureTokenSavings({
      baselineTokens: 0,
      optimizedTokens: 0,
    });
    expect(zeroBaseline.savingsRatio).toBe(0);
    expect(zeroBaseline.savingsPct).toBe(0);
    expect(zeroBaseline.qualityScore).toBeNull();
    expect(zeroBaseline.qualityPreserved).toBeNull();
    expect(zeroBaseline.effectiveOptimization).toBe(false);
    expect(zeroBaseline.status).toBe('no_savings');

    expect(measureTokenSavings({ baselineTokens: 100, optimizedTokens: 30 })).toMatchObject({
      tokensSaved: 70,
      effectiveOptimization: false,
      status: 'quality_unverified',
    });
    expect(
      measureTokenSavings({
        baselineTokens: 100,
        optimizedTokens: Number.NaN,
        qualityScore: 1,
      })
    ).toMatchObject({
      tokensSaved: 0,
      effectiveOptimization: false,
      status: 'usage_unverified',
    });
  });
});
