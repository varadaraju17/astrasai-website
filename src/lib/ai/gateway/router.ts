import { isConfiguredValue } from '@/lib/env';
import {
  isApprovedFreeModel,
  isModelOnCooldown,
  type AiProviderId,
} from '@/lib/security/providerBudget';
import { GATEWAY_MODELS, type GatewayModelSpec } from '@/lib/ai/gateway/modelRegistry';
import type { ModelTier } from '@/lib/ai/tieredModels';

export function isProviderKeyConfigured(provider: AiProviderId): boolean {
  if (provider === 'groq') return isConfiguredValue(process.env.GROQ_API_KEY || '');
  if (provider === 'gemini') return isConfiguredValue(process.env.GEMINI_API_KEY || '');
  if (provider === 'openrouter') return isConfiguredValue(process.env.OPENROUTER_API_KEY || '');
  if (provider === 'cloudflare') {
    return (
      isConfiguredValue(process.env.CLOUDFLARE_ACCOUNT_ID || '') &&
      (isConfiguredValue(process.env.CLOUDFLARE_AI_API_TOKEN || '') ||
        isConfiguredValue(process.env.CLOUDFLARE_API_TOKEN || ''))
    );
  }
  return false;
}

export interface RouteCandidatesOptions {
  preferredModelId?: string;
  tier?: ModelTier;
  isConfidential?: boolean;
  requireJsonMode?: boolean;
  requireToolCalling?: boolean;
  skipCooldownCheck?: boolean;
}

/**
 * Selects eligible, configured, free-only model candidates ordered by preference,
 * tier match, privacy safety, and health (skipping models in active circuit-breaker cooldown).
 */
export async function selectGatewayCandidates(
  options: RouteCandidatesOptions = {}
): Promise<GatewayModelSpec[]> {
  const tierOrder: Record<ModelTier, number> = { low: 0, medium: 1, high: 2 };
  const targetRank = options.tier ? tierOrder[options.tier] : 1;

  const eligible = GATEWAY_MODELS.filter((spec) => {
    if (!isProviderKeyConfigured(spec.provider)) return false;
    const policy = isApprovedFreeModel(spec.provider, spec.model, {
      isConfidential: options.isConfidential,
    });
    if (!policy.allowed) return false;
    if (options.requireJsonMode && !spec.supportsJsonMode) return false;
    if (options.requireToolCalling && !spec.supportsToolCalling) return false;
    return true;
  });

  eligible.sort((a, b) => {
    if (options.preferredModelId) {
      const aPref = a.id === options.preferredModelId || a.model === options.preferredModelId;
      const bPref = b.id === options.preferredModelId || b.model === options.preferredModelId;
      if (aPref !== bPref) return aPref ? -1 : 1;
    }
    const aDist = Math.abs(tierOrder[a.tier] - targetRank);
    const bDist = Math.abs(tierOrder[b.tier] - targetRank);
    if (aDist !== bDist) return aDist - bDist;
    // Prefer higher remaining nominal RPD capacity across free pools
    return b.estimatedRpd - a.estimatedRpd;
  });

  if (options.skipCooldownCheck) return eligible;

  const healthy: GatewayModelSpec[] = [];
  for (const spec of eligible) {
    const cooling = await isModelOnCooldown(spec.provider, spec.model).catch(() => false);
    if (!cooling) healthy.push(spec);
  }
  return healthy;
}

export function listPublicGatewayModels() {
  return GATEWAY_MODELS.map((spec) => ({
    id: spec.id,
    provider: spec.provider,
    label: spec.label,
    tier: spec.tier,
    contextWindow: spec.contextWindow,
    maxOutputTokens: spec.maxOutputTokens,
    supportsJsonMode: spec.supportsJsonMode,
    supportsToolCalling: spec.supportsToolCalling,
    supportsParallelTools: spec.supportsParallelTools,
    trainsOnData: spec.trainsOnData,
    estimatedRpd: spec.estimatedRpd,
    configured: isProviderKeyConfigured(spec.provider),
  }));
}
