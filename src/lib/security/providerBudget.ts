import { checkRateLimit, getRateLimitCount, getUtcDayBucket } from '@/lib/security/rateLimit';

export type AiProviderId = 'gemini' | 'groq' | 'openrouter';

const PROVIDER_ENV_KEYS: Record<AiProviderId, string> = {
  gemini: 'GEMINI_PROVIDER_DAILY_LIMIT',
  groq: 'GROQ_PROVIDER_DAILY_LIMIT',
  openrouter: 'OPENROUTER_PROVIDER_DAILY_LIMIT',
};

const DEFAULT_PROVIDER_LIMITS: Record<AiProviderId, number> = {
  gemini: 800,
  groq: 1500,
  openrouter: 400,
};

export interface ProviderBudgetStatus {
  provider: AiProviderId;
  used: number;
  limit: number;
  pct: number;
}

export function getProviderDailyLimit(provider: AiProviderId): number {
  const raw = process.env[PROVIDER_ENV_KEYS[provider]]?.trim();
  const parsed = raw ? Number(raw) : NaN;
  if (Number.isSafeInteger(parsed) && parsed > 0) return parsed;
  return DEFAULT_PROVIDER_LIMITS[provider];
}

/**
 * Reserves one slot against the provider-wide UTC daily budget (including retries,
 * fallbacks, and routing calls) so shared keys cannot be exhausted silently.
 */
export async function reserveProviderCall(
  provider: AiProviderId,
  signal?: AbortSignal
): Promise<{ ok: boolean; retryAfter: number }> {
  const day = getUtcDayBucket();
  const limit = getProviderDailyLimit(provider);
  return checkRateLimit(`provider:${provider}:${day}`, 'global', limit, 86_400, signal);
}

/**
 * Returns live UTC-day utilization snapshots for the admin governance panel.
 */
export async function getProviderBudgetSnapshot(): Promise<ProviderBudgetStatus[]> {
  const day = getUtcDayBucket();
  const providers: AiProviderId[] = ['gemini', 'groq', 'openrouter'];
  const counts = await Promise.all(
    providers.map((provider) => getRateLimitCount(`provider:${provider}:${day}`, 'global'))
  );
  return providers.map((provider, idx) => {
    const limit = getProviderDailyLimit(provider);
    const used = counts[idx] ?? 0;
    return {
      provider,
      used,
      limit,
      pct: limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0,
    };
  });
}
