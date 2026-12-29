import {
  GATEWAY_MODELS,
  findGatewayModel,
  type GatewayModelSpec,
} from '@/lib/ai/gateway/modelRegistry';
import { isKnownFreeModel } from '@/lib/ai/healthRouter';
import type { ModelTier } from '@/lib/ai/tieredModels';

export type RoutingTaskKind =
  'classification' | 'rag_qa' | 'code_review' | 'creative_draft' | 'reasoning';

export type RoutingTier = 'deterministic' | ModelTier;

export const ROUTING_TIER_LADDER: readonly RoutingTier[] = [
  'deterministic',
  'low',
  'medium',
  'high',
];

export interface TaskRoutingProfile {
  taskKind: RoutingTaskKind;
  routingTier: RoutingTier;
  modelTier: ModelTier;
  temperature: number;
  maxOutputTokens: number;
  requireJsonMode: boolean;
  requireToolCalling: boolean;
  deterministicFirst: boolean;
  description: string;
}

export const TASK_ROUTING_PROFILES: Readonly<Record<RoutingTaskKind, TaskRoutingProfile>> = {
  classification: {
    taskKind: 'classification',
    routingTier: 'deterministic',
    modelTier: 'low',
    temperature: 0,
    maxOutputTokens: 256,
    requireJsonMode: true,
    requireToolCalling: false,
    deterministicFirst: true,
    description: 'Deterministic zero-temperature classification and structured label routing.',
  },
  rag_qa: {
    taskKind: 'rag_qa',
    routingTier: 'low',
    modelTier: 'low',
    temperature: 0.1,
    maxOutputTokens: 1024,
    requireJsonMode: false,
    requireToolCalling: false,
    deterministicFirst: false,
    description: 'Low-cost grounded retrieval QA within retrieved source passages.',
  },
  code_review: {
    taskKind: 'code_review',
    routingTier: 'medium',
    modelTier: 'medium',
    temperature: 0.15,
    maxOutputTokens: 2048,
    requireJsonMode: false,
    requireToolCalling: false,
    deterministicFirst: false,
    description: 'Balanced static-context code review, defect detection, and refactor guidance.',
  },
  creative_draft: {
    taskKind: 'creative_draft',
    routingTier: 'medium',
    modelTier: 'medium',
    temperature: 0.7,
    maxOutputTokens: 2048,
    requireJsonMode: false,
    requireToolCalling: false,
    deterministicFirst: false,
    description: 'Expressive marketing, copywriting, and multi-variant creative drafting.',
  },
  reasoning: {
    taskKind: 'reasoning',
    routingTier: 'high',
    modelTier: 'high',
    temperature: 0.2,
    maxOutputTokens: 4096,
    requireJsonMode: false,
    requireToolCalling: false,
    deterministicFirst: false,
    description: 'Deep multi-step reasoning, architecture synthesis, and edge-case analysis.',
  },
};

export interface SelectRoutingProfileOptions {
  isConfidential?: boolean;
  requireJsonMode?: boolean;
  requireToolCalling?: boolean;
  allowTierFallback?: boolean;
  outputHeadroomTokens?: number;
  candidates?: readonly (GatewayModelSpec | string)[];
}

export interface RoutingProfileSelection {
  taskKind: RoutingTaskKind;
  profile: TaskRoutingProfile;
  routingTier: RoutingTier;
  effectiveModelTier: ModelTier;
  selectedModel: GatewayModelSpec | null;
  candidates: GatewayModelSpec[];
  rejected: Array<{ id: string; reason: string }>;
  contextTokens: number;
  requiredWindowTokens: number;
  fitsContextWindow: boolean;
  tierFallbackUsed: boolean;
  temperature: number;
  maxOutputTokens: number;
  freeOnly: true;
  actualCostUsd: null;
}

const TIER_SEARCH_ORDER: Readonly<Record<RoutingTier, readonly ModelTier[]>> = {
  deterministic: ['low', 'medium', 'high'],
  low: ['low', 'medium', 'high'],
  medium: ['medium', 'high', 'low'],
  high: ['high', 'medium', 'low'],
};

function resolveCandidate(raw: GatewayModelSpec | string): {
  spec: GatewayModelSpec | null;
  rawId: string;
} {
  if (typeof raw === 'string') {
    return { spec: findGatewayModel(raw), rawId: raw };
  }
  const canonical = findGatewayModel(raw.id) ?? findGatewayModel(raw.model);
  if (!canonical || raw.freeTier !== true) {
    return { spec: null, rawId: raw.id || raw.model };
  }
  return { spec: canonical, rawId: raw.id || raw.model };
}

function normalizeTokenCount(raw: number): number {
  if (raw === Infinity) return Infinity;
  if (!Number.isFinite(raw)) return 0;
  return Math.max(0, Math.floor(raw));
}

/**
 * Selects the optimal free-only gateway model for a task kind and context size,
 * walking the deterministic -> low -> medium -> high tier ladder while strictly
 * enforcing context-window bounds and free-tier-only policies.
 */
export function selectRoutingProfile(
  taskKind: RoutingTaskKind,
  contextTokens: number,
  options: SelectRoutingProfileOptions = {}
): RoutingProfileSelection {
  if (!Object.prototype.hasOwnProperty.call(TASK_ROUTING_PROFILES, taskKind)) {
    throw new RangeError(`Unknown routing task kind: ${String(taskKind)}`);
  }

  const profile = TASK_ROUTING_PROFILES[taskKind];
  const normalizedContextTokens = normalizeTokenCount(contextTokens);
  const headroom = normalizeTokenCount(options.outputHeadroomTokens ?? 0);
  const requiredWindowTokens =
    normalizedContextTokens === Infinity ? Infinity : normalizedContextTokens + headroom;
  const requireJson = options.requireJsonMode ?? profile.requireJsonMode;
  const requireTools = options.requireToolCalling ?? profile.requireToolCalling;
  const allowFallback = options.allowTierFallback !== false;

  const rawPool: readonly (GatewayModelSpec | string)[] = options.candidates ?? GATEWAY_MODELS;
  const seenIds = new Set<string>();
  const rejected: Array<{ id: string; reason: string }> = [];
  const eligible: GatewayModelSpec[] = [];

  for (const raw of rawPool) {
    const { spec, rawId } = resolveCandidate(raw);
    if (!spec || spec.freeTier !== true || !isKnownFreeModel(spec.id)) {
      rejected.push({ id: rawId, reason: 'paid_or_unknown_blocked' });
      continue;
    }
    if (seenIds.has(spec.id)) continue;
    seenIds.add(spec.id);

    if (options.isConfidential && spec.trainsOnData) {
      rejected.push({ id: spec.id, reason: 'confidential_training_blocked' });
      continue;
    }
    if (requireJson && !spec.supportsJsonMode) {
      rejected.push({ id: spec.id, reason: 'json_mode_unsupported' });
      continue;
    }
    if (requireTools && !spec.supportsToolCalling) {
      rejected.push({ id: spec.id, reason: 'tool_calling_unsupported' });
      continue;
    }
    if (spec.contextWindow < requiredWindowTokens) {
      rejected.push({ id: spec.id, reason: 'context_window_exceeded' });
      continue;
    }
    if (!allowFallback && spec.tier !== profile.modelTier) {
      rejected.push({ id: spec.id, reason: 'tier_mismatch' });
      continue;
    }

    eligible.push(spec);
  }

  const tierPriority = TIER_SEARCH_ORDER[profile.routingTier];
  eligible.sort((a, b) => {
    const tierDiff = tierPriority.indexOf(a.tier) - tierPriority.indexOf(b.tier);
    if (tierDiff !== 0) return tierDiff;
    if (b.estimatedRpd !== a.estimatedRpd) return b.estimatedRpd - a.estimatedRpd;
    if (a.contextWindow !== b.contextWindow) return a.contextWindow - b.contextWindow;
    return a.id.localeCompare(b.id);
  });

  const selectedModel = eligible[0] ?? null;
  const effectiveModelTier = selectedModel ? selectedModel.tier : profile.modelTier;
  const tierFallbackUsed = selectedModel !== null && selectedModel.tier !== profile.modelTier;
  const routingTier: RoutingTier =
    selectedModel === null
      ? profile.routingTier
      : tierFallbackUsed
        ? selectedModel.tier
        : profile.routingTier;

  return {
    taskKind,
    profile,
    routingTier,
    effectiveModelTier,
    selectedModel,
    candidates: eligible,
    rejected,
    contextTokens: normalizedContextTokens,
    requiredWindowTokens,
    fitsContextWindow: selectedModel !== null,
    tierFallbackUsed,
    temperature: profile.temperature,
    maxOutputTokens: selectedModel
      ? Math.min(profile.maxOutputTokens, selectedModel.maxOutputTokens)
      : profile.maxOutputTokens,
    freeOnly: true,
    actualCostUsd: null,
  };
}

export interface TokenSavingsInput {
  baselineTokens: number;
  optimizedTokens: number;
  qualityScore?: number;
  minQualityThreshold?: number;
}

export interface TokenSavingsReport {
  baselineTokens: number;
  optimizedTokens: number;
  tokensSaved: number;
  savingsRatio: number;
  savingsPct: number;
  qualityScore: number | null;
  minQualityThreshold: number;
  qualityPreserved: boolean | null;
  effectiveOptimization: boolean;
  status:
    'effective' | 'quality_degraded' | 'quality_unverified' | 'usage_unverified' | 'no_savings';
  actualCostUsd: null;
}

function clampUnitInterval(value: number): number {
  return Math.min(1, Math.max(0, value));
}

/**
 * Measures token reduction between a baseline run and an optimized run while
 * verifying that response quality remains above the configured quality threshold.
 */
export function measureTokenSavings({
  baselineTokens,
  optimizedTokens,
  qualityScore,
  minQualityThreshold = 0.85,
}: TokenSavingsInput): TokenSavingsReport {
  const safeBaseline = Number.isFinite(baselineTokens)
    ? Math.max(0, Math.round(baselineTokens))
    : 0;
  const safeOptimized = Number.isFinite(optimizedTokens)
    ? Math.max(0, Math.round(optimizedTokens))
    : 0;
  const countsValid =
    Number.isFinite(baselineTokens) &&
    baselineTokens >= 0 &&
    Number.isFinite(optimizedTokens) &&
    optimizedTokens >= 0;
  const tokensSaved = countsValid ? safeBaseline - safeOptimized : 0;
  const rawRatio = safeBaseline > 0 ? tokensSaved / safeBaseline : 0;
  const savingsRatio = Math.round(rawRatio * 10_000) / 10_000;
  const savingsPct = Math.round(rawRatio * 10_000) / 100;

  const normalizedThreshold = Number.isFinite(minQualityThreshold)
    ? clampUnitInterval(minQualityThreshold)
    : 0.85;
  const normalizedQuality =
    typeof qualityScore === 'number' && Number.isFinite(qualityScore)
      ? Math.round(clampUnitInterval(qualityScore) * 10_000) / 10_000
      : null;

  const qualityPreserved =
    normalizedQuality === null ? null : normalizedQuality >= normalizedThreshold;
  const effectiveOptimization = countsValid && tokensSaved > 0 && qualityPreserved === true;
  let status: TokenSavingsReport['status'] = 'no_savings';
  if (!countsValid) status = 'usage_unverified';
  else if (qualityPreserved === false) status = 'quality_degraded';
  else if (effectiveOptimization) status = 'effective';
  else if (tokensSaved > 0) status = 'quality_unverified';

  return {
    baselineTokens: safeBaseline,
    optimizedTokens: safeOptimized,
    tokensSaved,
    savingsRatio,
    savingsPct,
    qualityScore: normalizedQuality,
    minQualityThreshold: normalizedThreshold,
    qualityPreserved,
    effectiveOptimization,
    status,
    actualCostUsd: null,
  };
}
