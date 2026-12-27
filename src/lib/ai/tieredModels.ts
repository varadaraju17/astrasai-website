import type { AiProviderId } from '@/lib/security/providerBudget';

export type ModelTier = 'low' | 'medium' | 'high';

export interface TieredModelCandidate {
  provider: AiProviderId;
  model: string;
  maxOutputTokens: number;
  timeoutMs: number;
}

/**
 * Single source of truth for free-tier model tiering inside Astras AI.
 * - low:    simple classification, short extraction, lightweight summaries (smallest quota burn)
 * - medium: standard generation, structured JSON conversion, chat
 * - high:   complex reasoning, security/technical synthesis, hard edge cases
 */
export const TIERED_FREE_MODELS: Record<ModelTier, readonly TieredModelCandidate[]> = {
  low: [
    { provider: 'groq', model: 'openai/gpt-oss-20b', maxOutputTokens: 512, timeoutMs: 12_000 },
    {
      provider: 'gemini',
      model: 'gemini-3.1-flash-lite',
      maxOutputTokens: 512,
      timeoutMs: 15_000,
    },
  ],
  medium: [
    {
      provider: 'gemini',
      model: 'gemini-3.5-flash-lite',
      maxOutputTokens: 4096,
      timeoutMs: 22_000,
    },
    { provider: 'groq', model: 'openai/gpt-oss-20b', maxOutputTokens: 2048, timeoutMs: 18_000 },
    { provider: 'openrouter', model: 'openrouter/free', maxOutputTokens: 4096, timeoutMs: 25_000 },
  ],
  high: [
    { provider: 'groq', model: 'openai/gpt-oss-120b', maxOutputTokens: 2048, timeoutMs: 25_000 },
    {
      provider: 'gemini',
      model: 'gemini-3.5-flash-lite',
      maxOutputTokens: 8192,
      timeoutMs: 25_000,
    },
    { provider: 'openrouter', model: 'openrouter/free', maxOutputTokens: 8192, timeoutMs: 25_000 },
  ],
};

export const TASK_MODEL_TIER = {
  intent_route: 'low',
  brand_sample: 'low',
  claim_summary: 'low',
  doc_structure: 'medium',
  website_builder: 'medium',
  chat_guest: 'low',
  chat_auth: 'medium',
  security_review: 'high',
} as const satisfies Record<string, ModelTier>;

export type TieredTaskId = keyof typeof TASK_MODEL_TIER;

export function getCandidatesForTask(task: TieredTaskId): readonly TieredModelCandidate[] {
  return TIERED_FREE_MODELS[TASK_MODEL_TIER[task]];
}
