import {
  GATEWAY_MODELS,
  findGatewayModel,
  type GatewayModelSpec,
} from '@/lib/ai/gateway/modelRegistry';
import { isProviderKeyConfigured } from '@/lib/ai/gateway/router';
import type { ModelTier } from '@/lib/ai/tieredModels';
import { computeLatencyPercentiles, computeTtftMs } from '@/lib/observability/metrics';
import {
  getModelFreeQuota,
  getModelTokenCount,
  isApprovedFreeModel,
  isFreeOnlyMode,
  isModelOnCooldown,
  isProviderDisabledByKillSwitch,
  resolveActualCostUsd,
  type AiProviderId,
} from '@/lib/security/providerBudget';
import { getRateLimitCount, getUtcDayBucket } from '@/lib/security/rateLimit';

export type HealthCostStatus = 'policy_free' | 'unknown';

export interface LatencyStatsInput {
  latenciesMs: readonly number[];
  ttftSamplesMs?: readonly number[];
  startedAtMs?: number;
  firstTokenAtMs?: number | null;
}

export interface LatencyStatsResult {
  count: number;
  p50: number;
  p95: number;
  p99: number;
  minMs: number;
  maxMs: number;
  avgMs: number;
  ttftMs: number | null;
  ttftP50Ms: number | null;
  ttftP95Ms: number | null;
}

export interface ModelHealthSample {
  modelId: string;
  latencyMs: number;
  ttftMs?: number | null;
  ok: boolean;
  status?: number;
  timestampMs?: number;
}

export interface ModelHealthOverride {
  latencyMs?: number;
  errorRate?: number;
  remainingQuotaRatio?: number;
  onCooldown?: boolean;
}

export interface RankedHealthyModel {
  spec: GatewayModelSpec;
  score: number;
  latencyMs: number;
  errorRate: number;
  remainingQuotaRatio: number;
}

export interface SelectHealthyFreeModelOptions {
  preferredModelId?: string;
  tier?: ModelTier;
  isConfidential?: boolean;
  requireJsonMode?: boolean;
  requireToolCalling?: boolean;
  candidates?: readonly (GatewayModelSpec | string)[];
  skipKeyCheck?: boolean;
  skipCooldownCheck?: boolean;
  healthOverrides?: Readonly<Record<string, ModelHealthOverride>>;
}

export interface HealthyModelSelection {
  selected: GatewayModelSpec | null;
  ranked: RankedHealthyModel[];
  rejected: Array<{ id: string; reason: string }>;
  costStatus: HealthCostStatus;
  actualCostUsd: number | null;
}

const MAX_HEALTH_SAMPLES_PER_MODEL = 50;
const DEFAULT_NEUTRAL_LATENCY_MS = 800;

interface ModelHealthWindow {
  latenciesMs: number[];
  ttftSamplesMs: number[];
  outcomes: boolean[];
}

const healthSamples = new Map<string, ModelHealthWindow>();

/**
 * Computes P50/P95/P99 latency percentiles and TTFT metrics using real observed samples.
 */
export function computeLatencyStats(
  input: readonly number[] | LatencyStatsInput,
  extra?: Omit<LatencyStatsInput, 'latenciesMs'>
): LatencyStatsResult {
  const normalized: LatencyStatsInput = Array.isArray(input)
    ? { latenciesMs: input, ...extra }
    : (input as LatencyStatsInput);

  const percentiles = computeLatencyPercentiles(normalized.latenciesMs);
  const ttftList = (normalized.ttftSamplesMs ?? []).filter((n) => Number.isFinite(n) && n >= 0);
  const ttftPercentiles = ttftList.length > 0 ? computeLatencyPercentiles(ttftList) : null;

  const directTtft =
    normalized.startedAtMs !== undefined && normalized.firstTokenAtMs !== undefined
      ? computeTtftMs(normalized.startedAtMs, normalized.firstTokenAtMs)
      : ttftList.length > 0
        ? Math.round(ttftList[ttftList.length - 1])
        : null;

  return {
    count: percentiles.count,
    p50: percentiles.p50Ms,
    p95: percentiles.p95Ms,
    p99: percentiles.p99Ms,
    minMs: percentiles.minMs,
    maxMs: percentiles.maxMs,
    avgMs: percentiles.avgMs,
    ttftMs: directTtft,
    ttftP50Ms: ttftPercentiles ? ttftPercentiles.p50Ms : null,
    ttftP95Ms: ttftPercentiles ? ttftPercentiles.p95Ms : null,
  };
}

export function recordModelHealthSample(sample: ModelHealthSample): void {
  const key = sample.modelId.trim();
  if (!key) return;
  let win = healthSamples.get(key);
  if (!win) {
    win = { latenciesMs: [], ttftSamplesMs: [], outcomes: [] };
    healthSamples.set(key, win);
  }
  if (Number.isFinite(sample.latencyMs) && sample.latencyMs >= 0) {
    if (win.latenciesMs.length >= MAX_HEALTH_SAMPLES_PER_MODEL) win.latenciesMs.shift();
    win.latenciesMs.push(Math.round(sample.latencyMs));
  }
  if (typeof sample.ttftMs === 'number' && Number.isFinite(sample.ttftMs) && sample.ttftMs >= 0) {
    if (win.ttftSamplesMs.length >= MAX_HEALTH_SAMPLES_PER_MODEL) win.ttftSamplesMs.shift();
    win.ttftSamplesMs.push(Math.round(sample.ttftMs));
  }
  if (win.outcomes.length >= MAX_HEALTH_SAMPLES_PER_MODEL) win.outcomes.shift();
  win.outcomes.push(Boolean(sample.ok));
}

export function getModelHealthSnapshot(modelId: string): {
  sampleCount: number;
  errorRate: number;
  latency: LatencyStatsResult;
} {
  const win = healthSamples.get(modelId.trim());
  if (!win || win.outcomes.length === 0) {
    return {
      sampleCount: 0,
      errorRate: 0,
      latency: computeLatencyStats([]),
    };
  }
  const failures = win.outcomes.filter((ok) => !ok).length;
  return {
    sampleCount: win.outcomes.length,
    errorRate: failures / win.outcomes.length,
    latency: computeLatencyStats({
      latenciesMs: win.latenciesMs,
      ttftSamplesMs: win.ttftSamplesMs,
    }),
  };
}

export function resetModelHealthSamples(): void {
  healthSamples.clear();
}

/**
 * Strictly verifies that a model is both registered in `GATEWAY_MODELS` and backed
 * by a `MODEL_FREE_TIER_LIMITS` entry — guaranteeing paid or unknown models are never allowed.
 */
export function isKnownFreeModel(
  idOrModel: string,
  options?: { isConfidential?: boolean }
): boolean {
  const spec = findGatewayModel(idOrModel);
  if (!spec || spec.freeTier !== true) return false;
  const quota = getModelFreeQuota(spec.provider, spec.model);
  if (!quota || quota.freeTier !== true) return false;
  const policy = isApprovedFreeModel(spec.provider, spec.model, {
    isConfidential: options?.isConfidential,
  });
  return policy.allowed;
}

function getHealthCostStatus(): HealthCostStatus {
  return isFreeOnlyMode() ? 'policy_free' : 'unknown';
}

async function computeRemainingQuotaRatio(
  spec: GatewayModelSpec,
  override?: ModelHealthOverride
): Promise<number> {
  if (
    typeof override?.remainingQuotaRatio === 'number' &&
    Number.isFinite(override.remainingQuotaRatio)
  ) {
    return Math.min(1, Math.max(0, override.remainingQuotaRatio));
  }

  const quota = getModelFreeQuota(spec.provider, spec.model);
  if (!quota) return 0;

  const day = getUtcDayBucket();
  const safeModel = spec.model.replace(/[^a-zA-Z0-9._-]/g, '_');
  try {
    const [usedRpd, usedTokens] = await Promise.all([
      getRateLimitCount(`model:${spec.provider}:${safeModel}:${day}`, 'global'),
      getModelTokenCount(spec.provider, spec.model, day),
    ]);
    const rpdRatio = quota.rpd > 0 ? Math.max(0, (quota.rpd - usedRpd) / quota.rpd) : 0;
    const tpdRatio = quota.tpd > 0 ? Math.max(0, (quota.tpd - usedTokens) / quota.tpd) : 0;
    return Math.min(1, Math.min(rpdRatio, tpdRatio));
  } catch {
    return 1;
  }
}

function resolveCandidateSpec(raw: GatewayModelSpec | string): {
  spec: GatewayModelSpec | null;
  rawId: string;
} {
  if (typeof raw === 'string') {
    return { spec: findGatewayModel(raw), rawId: raw };
  }
  const canonical = findGatewayModel(raw.id) ?? findGatewayModel(raw.model);
  return { spec: canonical, rawId: raw.id || raw.model };
}

/**
 * Selects the healthiest free-tier model by scoring recent latency, error rate,
 * and remaining free quota. NEVER returns paid or unknown models regardless of flags.
 */
export async function selectHealthyFreeModel(
  options: SelectHealthyFreeModelOptions = {}
): Promise<HealthyModelSelection> {
  const tierOrder: Record<ModelTier, number> = { low: 0, medium: 1, high: 2 };
  const targetRank = options.tier ? tierOrder[options.tier] : 1;
  const costStatus = getHealthCostStatus();
  const actualCostUsd = resolveActualCostUsd();

  const rawPool: readonly (GatewayModelSpec | string)[] = options.candidates ?? GATEWAY_MODELS;
  const seenIds = new Set<string>();
  const rejected: Array<{ id: string; reason: string }> = [];
  const eligible: GatewayModelSpec[] = [];

  for (const raw of rawPool) {
    const { spec, rawId } = resolveCandidateSpec(raw);
    if (!spec || !isKnownFreeModel(spec.id, { isConfidential: options.isConfidential })) {
      rejected.push({ id: rawId, reason: 'paid_or_unknown_blocked' });
      continue;
    }
    if (seenIds.has(spec.id)) continue;
    seenIds.add(spec.id);

    if (isProviderDisabledByKillSwitch(spec.provider as AiProviderId)) {
      rejected.push({ id: spec.id, reason: 'provider_kill_switch' });
      continue;
    }
    if (!options.skipKeyCheck && !isProviderKeyConfigured(spec.provider)) {
      rejected.push({ id: spec.id, reason: 'provider_unconfigured' });
      continue;
    }
    if (options.requireJsonMode && !spec.supportsJsonMode) {
      rejected.push({ id: spec.id, reason: 'json_mode_unsupported' });
      continue;
    }
    if (options.requireToolCalling && !spec.supportsToolCalling) {
      rejected.push({ id: spec.id, reason: 'tool_calling_unsupported' });
      continue;
    }
    eligible.push(spec);
  }

  const ranked: RankedHealthyModel[] = [];
  for (const spec of eligible) {
    const override = options.healthOverrides?.[spec.id] ?? options.healthOverrides?.[spec.model];
    const onCooldown =
      typeof override?.onCooldown === 'boolean'
        ? override.onCooldown
        : options.skipCooldownCheck
          ? false
          : await isModelOnCooldown(spec.provider, spec.model).catch(() => false);
    if (onCooldown) {
      rejected.push({ id: spec.id, reason: 'model_cooldown' });
      continue;
    }

    const remainingQuotaRatio = await computeRemainingQuotaRatio(spec, override);
    if (remainingQuotaRatio <= 0) {
      rejected.push({ id: spec.id, reason: 'quota_exhausted' });
      continue;
    }

    const snapshot = getModelHealthSnapshot(spec.id);
    const latencyMs =
      typeof override?.latencyMs === 'number' && Number.isFinite(override.latencyMs)
        ? Math.max(0, override.latencyMs)
        : snapshot.latency.count > 0
          ? snapshot.latency.p50
          : DEFAULT_NEUTRAL_LATENCY_MS;
    const errorRate =
      typeof override?.errorRate === 'number' && Number.isFinite(override.errorRate)
        ? Math.min(1, Math.max(0, override.errorRate))
        : snapshot.errorRate;

    const latencyScore = 1 / (1 + latencyMs / 1000);
    const reliabilityScore = Math.max(0, 1 - errorRate);
    const tierScore = Math.max(0, 1 - Math.abs(tierOrder[spec.tier] - targetRank) * 0.25);
    const isPreferred =
      Boolean(options.preferredModelId) &&
      (spec.id === options.preferredModelId || spec.model === options.preferredModelId);
    const preferredBonus = isPreferred ? 0.25 : 0;

    const score =
      Math.round(
        (0.35 * reliabilityScore +
          0.3 * latencyScore +
          0.25 * remainingQuotaRatio +
          0.1 * tierScore +
          preferredBonus) *
          10_000
      ) / 10_000;

    ranked.push({
      spec,
      score,
      latencyMs,
      errorRate,
      remainingQuotaRatio,
    });
  }

  ranked.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.remainingQuotaRatio !== a.remainingQuotaRatio) {
      return b.remainingQuotaRatio - a.remainingQuotaRatio;
    }
    return b.spec.estimatedRpd - a.spec.estimatedRpd;
  });

  return {
    selected: ranked[0]?.spec ?? null,
    ranked,
    rejected,
    costStatus,
    actualCostUsd,
  };
}
