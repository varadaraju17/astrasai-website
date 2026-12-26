import type { AiProviderId } from '@/lib/security/providerBudget';
import type { ModelTier } from '@/lib/ai/tieredModels';

export interface GatewayModelSpec {
  id: string;
  provider: AiProviderId;
  model: string;
  label: string;
  tier: ModelTier;
  contextWindow: number;
  maxOutputTokens: number;
  supportsJsonMode: boolean;
  supportsToolCalling: boolean;
  supportsParallelTools: boolean;
  trainsOnData: boolean;
  freeTier: true;
  estimatedRpd: number;
  /** Shadow API cost per 1M tokens (USD) for FinOps comparison only — actual billing is $0. */
  shadowInputUsdPerM: number;
  shadowOutputUsdPerM: number;
}

export const GATEWAY_MODELS: readonly GatewayModelSpec[] = [
  {
    id: 'groq/gpt-oss-120b',
    provider: 'groq',
    model: 'openai/gpt-oss-120b',
    label: 'GPT-OSS 120B (Groq)',
    tier: 'high',
    contextWindow: 131_072,
    maxOutputTokens: 4_096,
    supportsJsonMode: true,
    supportsToolCalling: true,
    supportsParallelTools: false,
    trainsOnData: false,
    freeTier: true,
    estimatedRpd: 100,
    shadowInputUsdPerM: 0.15,
    shadowOutputUsdPerM: 0.6,
  },
  {
    id: 'groq/gpt-oss-20b',
    provider: 'groq',
    model: 'openai/gpt-oss-20b',
    label: 'GPT-OSS 20B (Groq)',
    tier: 'low',
    contextWindow: 131_072,
    maxOutputTokens: 4_096,
    supportsJsonMode: true,
    supportsToolCalling: true,
    supportsParallelTools: false,
    trainsOnData: false,
    freeTier: true,
    estimatedRpd: 100,
    shadowInputUsdPerM: 0.05,
    shadowOutputUsdPerM: 0.2,
  },
  {
    id: 'groq/qwen3.8-27b',
    provider: 'groq',
    model: 'qwen/qwen3.8-27b',
    label: 'Qwen 3.8 27B (Groq)',
    tier: 'medium',
    contextWindow: 65_536,
    maxOutputTokens: 4_096,
    supportsJsonMode: true,
    supportsToolCalling: true,
    supportsParallelTools: false,
    trainsOnData: false,
    freeTier: true,
    estimatedRpd: 100,
    shadowInputUsdPerM: 0.1,
    shadowOutputUsdPerM: 0.3,
  },
  {
    id: 'gemini/3.5-flash-lite',
    provider: 'gemini',
    model: 'gemini-3.5-flash-lite',
    label: 'Gemini 3.5 Flash-Lite',
    tier: 'medium',
    contextWindow: 1_000_000,
    maxOutputTokens: 8_192,
    supportsJsonMode: true,
    supportsToolCalling: true,
    supportsParallelTools: true,
    trainsOnData: true,
    freeTier: true,
    estimatedRpd: 500,
    shadowInputUsdPerM: 0.1,
    shadowOutputUsdPerM: 0.4,
  },
  {
    id: 'gemini/3.1-flash-lite',
    provider: 'gemini',
    model: 'gemini-3.1-flash-lite',
    label: 'Gemini 3.1 Flash-Lite',
    tier: 'low',
    contextWindow: 1_000_000,
    maxOutputTokens: 4_096,
    supportsJsonMode: true,
    supportsToolCalling: true,
    supportsParallelTools: true,
    trainsOnData: true,
    freeTier: true,
    estimatedRpd: 500,
    shadowInputUsdPerM: 0.075,
    shadowOutputUsdPerM: 0.3,
  },
  {
    id: 'cloudflare/llama-3.1-8b',
    provider: 'cloudflare',
    model: '@cf/meta/llama-3.1-8b-instruct',
    label: 'Llama 3.1 8B (Cloudflare)',
    tier: 'low',
    contextWindow: 32_768,
    maxOutputTokens: 2_048,
    supportsJsonMode: false,
    supportsToolCalling: false,
    supportsParallelTools: false,
    trainsOnData: false,
    freeTier: true,
    estimatedRpd: 120,
    shadowInputUsdPerM: 0.05,
    shadowOutputUsdPerM: 0.1,
  },
  {
    id: 'openrouter/free',
    provider: 'openrouter',
    model: 'openrouter/free',
    label: 'OpenRouter Free Router',
    tier: 'medium',
    contextWindow: 65_536,
    maxOutputTokens: 4_096,
    supportsJsonMode: true,
    supportsToolCalling: true,
    supportsParallelTools: false,
    trainsOnData: false,
    freeTier: true,
    estimatedRpd: 50,
    shadowInputUsdPerM: 0,
    shadowOutputUsdPerM: 0,
  },
];

export function findGatewayModel(idOrModel: string): GatewayModelSpec | null {
  const key = idOrModel.trim();
  return GATEWAY_MODELS.find((m) => m.id === key || m.model === key) ?? null;
}

export function estimateShadowCostUsd(
  spec: GatewayModelSpec,
  promptTokens: number,
  completionTokens: number
): number {
  const input = (Math.max(0, promptTokens) / 1_000_000) * spec.shadowInputUsdPerM;
  const output = (Math.max(0, completionTokens) / 1_000_000) * spec.shadowOutputUsdPerM;
  return Math.round((input + output) * 1_000_000) / 1_000_000;
}
