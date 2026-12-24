export type TierKey = 'guest' | 'free' | 'pro' | 'admin';

export interface TierQuota {
  label: string;
  askPerDay: number;
  askCooldownSeconds: number;
  previewsPerDay: number;
  previewCooldownSeconds: number;
  savedPreviewsMax: number;
}

export const TIER_QUOTAS: Record<TierKey, TierQuota> = {
  guest: {
    label: 'Guest',
    askPerDay: 5,
    askCooldownSeconds: 10,
    previewsPerDay: 0,
    previewCooldownSeconds: 60,
    savedPreviewsMax: 0,
  },
  free: {
    label: 'Free Member',
    askPerDay: 30,
    askCooldownSeconds: 3,
    previewsPerDay: 3,
    previewCooldownSeconds: 60,
    savedPreviewsMax: 3,
  },
  pro: {
    label: 'Pro / Client',
    askPerDay: 200,
    askCooldownSeconds: 2,
    previewsPerDay: 25,
    previewCooldownSeconds: 15,
    savedPreviewsMax: 50,
  },
  admin: {
    label: 'Admin',
    askPerDay: 1000,
    askCooldownSeconds: 0,
    previewsPerDay: 200,
    previewCooldownSeconds: 0,
    savedPreviewsMax: 500,
  },
};

export function resolveTier(role: 'user' | 'client' | 'admin', plan: 'free' | 'pro'): TierKey {
  if (role === 'admin') return 'admin';
  if (role === 'client' || plan === 'pro') return 'pro';
  return 'free';
}
